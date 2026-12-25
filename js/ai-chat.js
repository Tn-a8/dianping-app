// AI 探店助手：SSE 流式调用、轻量 Markdown 渲染与会话本地暂存工具
// 依赖全局 util（js/common.js），需在 common.js 之后引入

/** 后端会话滑动 TTL（30 分钟），前端暂存记录与之对齐 */
const AI_CHAT_TTL = 30 * 60 * 1000;

/**
 * 转义 HTML 特殊字符，防止 XSS
 */
function aiEscapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * 行内格式：`行内代码`、**粗体**（入参须为已转义文本）
 */
function aiRenderInline(s) {
  const codes = [];
  let out = s.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return "\u0000" + (codes.length - 1) + "\u0000";
  });
  out = out
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>");
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => "<code>" + codes[+i] + "</code>");
}

/**
 * 轻量 Markdown 渲染：先整体转义 HTML，再只识别标题、有序/无序列表（支持一层嵌套）、分隔线、粗体、行内代码与换行
 * @param {string} src 原始 Markdown 文本
 * @returns {string} 安全的 HTML 字符串
 */
function renderAiMarkdown(src) {
  const lines = aiEscapeHtml(src).replace(/\r\n?/g, "\n").split("\n");
  let html = "";
  let para = [];
  let list = null; // { type, start, items: [{ html, subs: [{ type, start, items: [{ html }] }] }] }

  const renderList = (l) => {
    const start = l.type === "ol" && l.start > 1 ? ' start="' + l.start + '"' : "";
    const items = l.items.map(it => {
      const subs = (it.subs || []).map(renderList).join("");
      return "<li>" + it.html + subs + "</li>";
    }).join("");
    return "<" + l.type + start + ">" + items + "</" + l.type + ">";
  };
  const flushPara = () => {
    if (para.length) {
      html += "<p>" + para.join("<br>") + "</p>";
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      html += renderList(list);
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      // 空行只结束段落；列表保持打开，保证 “1. … 空行 2. …” 编号连续
      flushPara();
      continue;
    }
    const indent = line.match(/^\s*/)[0].length;
    const text = line.trim();
    let m;

    if ((m = text.match(/^(#{1,6})\s+(.*)$/))) {
      flushPara();
      flushList();
      html += '<div class="md-h md-h' + Math.min(m[1].length, 3) + '">' + aiRenderInline(m[2]) + "</div>";
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(text)) {
      flushPara();
      flushList();
      html += "<hr>";
      continue;
    }

    const ulM = text.match(/^[-*+•]\s+(.*)$/);
    const olM = text.match(/^(\d+)(?:[.)]\s+|、\s*)(.*)$/);
    if (ulM || olM) {
      flushPara();
      const type = ulM ? "ul" : "ol";
      const content = aiRenderInline(ulM ? ulM[1] : olM[2]);
      const start = olM ? parseInt(olM[1], 10) : 1;
      if (list && indent >= 2 && list.items.length) {
        // 缩进列表项：挂到上一个顶层列表项下作为子列表
        const parent = list.items[list.items.length - 1];
        let sub = parent.subs[parent.subs.length - 1];
        if (!sub || sub.type !== type) {
          sub = { type, start, items: [] };
          parent.subs.push(sub);
        }
        sub.items.push({ html: content });
      } else {
        if (!list || list.type !== type) {
          flushList();
          list = { type, start, items: [] };
        }
        list.items.push({ html: content, subs: [] });
      }
      continue;
    }

    if (list && indent >= 2 && list.items.length) {
      // 缩进的普通文本：并入上一个列表项
      const parent = list.items[list.items.length - 1];
      const sub = parent.subs[parent.subs.length - 1];
      if (sub && sub.items.length) {
        sub.items[sub.items.length - 1].html += "<br>" + aiRenderInline(text);
      } else {
        parent.html += "<br>" + aiRenderInline(text);
      }
      continue;
    }

    flushList();
    para.push(aiRenderInline(text));
  }
  flushPara();
  flushList();
  return html;
}

/**
 * 调用后端 SSE 流式问答接口（POST，须用 fetch + ReadableStream，不走 axios 拦截器）
 * @param {string} message 用户提问内容
 * @param {object} options 回调与控制项
 * @param {function({chatId: string, content: string, isEnd: boolean})} options.onMessage 收到增量正文回调
 * @param {function({chatId: string, isEnd: boolean, aborted?: boolean})} [options.onDone] 流正常结束（或被主动中断）回调
 * @param {function(string)} [options.onError] 业务错误或网络异常回调（参数为可直接展示的中文文案）
 * @param {boolean} [options.reChat=false] 是否重新生成
 * @param {AbortSignal} [options.signal] 用于「停止生成」中断请求
 */
async function streamAiChat(message, { onMessage, onDone, onError, reChat = false, signal } = {}) {
  const token = sessionStorage.getItem("token");
  const headers = { "Content-Type": "application/json; charset=utf-8" };
  if (token) {
    headers["authorization"] = token;
  }

  let resp;
  try {
    resp = await fetch(util.commonURL + "/ai/chat/stream", {
      method: "POST",
      headers,
      body: JSON.stringify({ message, reChat }),
      signal
    });
  } catch (err) {
    // 用户主动中断时不提示错误
    if (err && err.name === "AbortError") {
      if (onDone) onDone({ chatId: "", isEnd: true, aborted: true });
      return;
    }
    if (onError) onError("网络连接异常，请稍后再试");
    return;
  }

  // fetch 不经过 common.js 响应拦截器，须手动处理 401
  if (resp.status === 401) {
    if (onError) onError("请先登录");
    setTimeout(() => { location.href = "/login.html"; }, 200);
    return;
  }
  if (!resp.ok || !resp.body) {
    if (onError) onError("AI 助手暂不可用，请稍后再试");
    return;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let completed = false;

  // 解析单个完整 SSE 事件块（空行分隔）
  const dispatchBlock = (block) => {
    let eventName = "message";
    const dataLines = [];
    for (const rawLine of block.split(/\r?\n/)) {
      if (rawLine.startsWith("event:")) {
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith("data:")) {
        dataLines.push(rawLine.slice(5).trim());
      }
    }
    if (dataLines.length === 0 || completed) return;

    let payload;
    try {
      payload = JSON.parse(dataLines.join("\n"));
    } catch (e) {
      return;
    }

    if (eventName === "message") {
      if (onMessage) onMessage(payload);
    } else if (eventName === "done") {
      completed = true;
      if (onDone) onDone(payload);
    } else if (eventName === "error") {
      completed = true;
      if (onError) onError(payload.errorMsg || "AI 助手暂不可用，请稍后再试");
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });

      // 按双换行拆分完整事件块，残留半包留在 buffer 等待下一块
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || "";
      for (const block of blocks) {
        if (block.trim()) dispatchBlock(block);
      }
    }
    if (buffer.trim()) {
      dispatchBlock(buffer);
    }
    if (!completed && onDone) {
      completed = true;
      onDone({ chatId: "", isEnd: true });
    }
  } catch (err) {
    if (err && err.name === "AbortError") {
      if (!completed && onDone) {
        completed = true;
        onDone({ chatId: "", isEnd: true, aborted: true });
      }
      return;
    }
    if (!completed && onError) {
      completed = true;
      onError("流式接收中断，请稍后再试");
    }
  }
}

/**
 * 对话记录本地暂存（sessionStorage，按用户 ID 隔离，关闭标签页即清空）
 */
const AiChatStore = {
  key(userId) {
    return "aiChat:" + userId;
  },
  /** 读取记录；超过 30 分钟未活跃视为后端会话已失效，直接清空 */
  load(userId) {
    try {
      const raw = sessionStorage.getItem(this.key(userId));
      if (!raw) return [];
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.messages) || Date.now() - (saved.lastActive || 0) > AI_CHAT_TTL) {
        this.clear(userId);
        return [];
      }
      return saved.messages;
    } catch (e) {
      this.clear(userId);
      return [];
    }
  },
  save(userId, messages, lastActive) {
    try {
      sessionStorage.setItem(this.key(userId), JSON.stringify({ messages, lastActive }));
    } catch (e) {
      console.log(e);
    }
  },
  lastActive(userId) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(this.key(userId)) || "null");
      return (saved && saved.lastActive) || 0;
    } catch (e) {
      return 0;
    }
  },
  clear(userId) {
    sessionStorage.removeItem(this.key(userId));
  }
};
