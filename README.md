# 黑马点评 · 移动端 H5 前端（Apple iOS HIG 风格）

基于 **Vue 2 + Axios + Element UI** 零打包构建的本地生活与探店社区移动端 H5 前端，已完成 Apple iOS HIG 视觉改版（桌面端 430px 定宽居中、毛玻璃导航与悬浮 Dock、原生 SVG 图标组件），完整对接商户浏览、两级探店点评、优惠券高并发秒杀与 **AI 探店助手（SSE 流式问答）**。

> 对应后端仓库：[Tn-a8/dianping](https://github.com/Tn-a8/dianping)（Spring Boot `8081`，Nginx `8080` 通过 `/api` 反向代理）

---

## 完整操作演示

> 完整串联：**发现页浏览商户** → **分类与评分排序** → **探店笔记与两级点评** → **查看优惠券与秒杀库存** → **秒杀下单（Toast 回显全局唯一订单 ID 与库存实时 -1）** → **一人一单防重拦截** → **AI 探店助手 SSE 流式问答**

<p align="center">
  <img src="./docs/readme/demo-flow.gif" alt="黑马点评完整操作流程演示" width="320" />
</p>

---

## 核心功能实景展示

### 一、商户浏览与点评

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/01-discover-home.png" alt="发现首页" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/index.html</code><br/>
        <b>用户操作：</b>进入发现页浏览 10 大商户分类宫格与横向精选卡片，下滑热门笔记瀑布流并触底分页加载、点击红心点赞。<br/>
        <b>技术点：</b>对接 <code>/shop-type/list</code> 与 <code>/blog/hot</code>；前端 <code>onScroll</code> 具备 <code>loading</code> 防并发与 <code>noMore</code> 终止保护，支持 <code>1~3</code> 篇笔记自适应网格排版，底部 5-Tab 毛玻璃导航复用 <code>&lt;foot-bar&gt;</code> 与线性/实心 SVG <code>&lt;v-icon&gt;</code> 组件。
      </p>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/02-shop-list-sort.png" alt="分类商户与评分排序" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/shop-list.html?type=1&amp;name=美食</code><br/>
        <b>用户操作：</b>从首页点击「美食」分类进入列表页，横向切换分类胶囊，点击顶部 iOS 分段控件切换「综合 / 人气 / 评分」排序并点击商户卡片进入详情。<br/>
        <b>技术点：</b>对接 <code>GET /shop/of/type</code> 动态传参分页，分值由后端整型 <code>score / 10</code> 格式化为一星到五星动态高亮，列表按需滚动续拉。
      </p>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/03-blog-detail-comments.png" alt="探店笔记两级点评" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/blog-detail.html?id=4</code><br/>
        <b>用户操作：</b>阅读探店图文与关联商户卡片，在底部悬浮 Dock 输入框发表一级评论，点击楼层切换 <code>回复 @昵称</code> 发送二级回复，并支持本人评论二次确认级联删除。<br/>
        <b>技术点：</b>正文去除 <code>v-html</code> 改用纯文本插值 + <code>white-space: pre-line</code> 兼顾换行保留与 XSS 防护；每批一级评论并发拉取各楼层首屏二级回复 <code>/blog-comments/replies/{parentId}</code> 并按 <code>answerId</code> 匹配 <code>@昵称</code>；作者头像绑定主页跳转，本人笔记额外开放编辑与删除双入口。
      </p>
    </td>
  </tr>
</table>

---

### 二、优惠券秒杀

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/04-seckill-before.png" alt="商户详情与优惠券展示" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/shop-detail.html?id=1</code><br/>
        <b>用户操作：</b>查看商户头图横滑、评分、营业时间与地址，浏览同店展示的普通代金券（9.5 折）与限时秒杀券（8 折、剩余 100 张及活动时间窗）。<br/>
        <b>技术点：</b>头图采用 CSS <code>scroll-snap-type: x mandatory</code> 横向单屏滑动；前端自动过滤已结束券并区分 <code>未开始 / 已抢完 / 限时抢购</code> 状态，金额由“分”统一格式化展示并实时计算折扣。
      </p>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/05-seckill-success.png" alt="秒杀下单成功与订单ID回显" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/shop-detail.html?id=1</code><br/>
        <b>用户操作：</b>点击「100元限时秒杀券」的「限时抢购」按钮发起秒杀，页面顶部毛玻璃 Toast 即时回显 <code>抢购成功，订单id：675846729324560400</code>，卡片库存同步更新为 <code>剩余 99 张</code>。<br/>
        <b>技术点：</b>调用 <code>POST /voucher-order/seckill/{id}</code>，请求前实时校验 <code>sessionStorage</code> 登录态并启用 <code>seckillingId</code> 防连点锁；成功后前端乐观扣减展示库存并于 500ms 后调用 <code>/voucher/list/{shopId}</code> 与服务端最终库存对齐（当前系统无独立订单列表页，下单结果以订单 ID 回显为准）。
      </p>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/06-seckill-dedup.png" alt="一人一单防重复下单拦截" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/shop-detail.html?id=1</code><br/>
        <b>用户操作：</b>同一登录账号再次点击已抢购过的「100元限时秒杀券」，页面立即弹出 <code>不能重复下单</code> 提示且库存保持 <code>剩余 99 张</code> 不变。<br/>
        <b>技术点：</b>对接后端 Redis Lua 原子脚本（<code>seckill.lua</code>）与数据库唯一索引兜底校验，<code>js/common.js</code> 响应拦截器自动解包 <code>success: false</code> 并直接将 <code>errorMsg</code> 交由 Element UI 移动端 Toast 展示。
      </p>
    </td>
  </tr>
</table>

---

### 三、AI 探店助手

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/07-ai-welcome.png" alt="AI探店助手欢迎页" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/ai-chat.html</code><br/>
        <b>用户操作：</b>点击底部导航栏首页与「发布」之间的「AI助手」Tab 进入页面，查看能力说明与 4 个知识库快捷问题胶囊，支持一键点选直接提问或底部自动增高多行输入。<br/>
        <b>技术点：</b>进页通过原生 <code>fetch</code> 校验 <code>/user/me</code>（未登录停留本页展示登录引导而非强跳）；底部 <code>textarea</code> 支持 1000 字限制、<code>≥900</code> 字计数、<code>Shift+Enter</code> 换行与中文输入法组字期防误发。
      </p>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/08-ai-shop-rag.png" alt="AI探店助手餐厅RAG流式推荐" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/ai-chat.html</code><br/>
        <b>用户操作：</b>点击快捷问题「运河上街人均100以内有哪些推荐餐厅？」，先出现三点跳动「思考中…」与黑色停止按钮，随后逐词打字机流式输出推荐餐厅的评分、人均、营业时间与地址。<br/>
        <b>技术点：</b>基于 <code>fetch</code> + <code>ReadableStream</code> 解析 <code>POST /api/ai/chat/stream</code> 的 <code>message / done / error</code> SSE 事件与 UTF-8 跨块半包拼接，支持 <code>AbortController</code> 随时停止生成；自研零依赖 <code>renderAiMarkdown</code> 先全量转义 HTML 防 XSS，再实时渲染粗体与嵌套有序/无序列表。
      </p>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="./docs/readme/09-ai-rule-rag.png" alt="AI探店助手新对话与规则问答" width="230" />
      <p align="left">
        <b>页面路径：</b><code>/ai-chat.html</code><br/>
        <b>用户操作：</b>点击右上角「新对话」确认清空上下文，再次点击「秒杀券一个人能抢几张？」，流式获取平台一人一单规则解答。<br/>
        <b>技术点：</b>「新对话」调用 <code>DELETE /ai/chat/session</code> 同步清理后端 Redis 托管会话与前端按用户 ID 隔离的 <code>sessionStorage</code> 暂存（30 分钟过期与后端 TTL 对齐），切换 Tab 返回不丢记录。
      </p>
    </td>
  </tr>
</table>

---

## 技术栈与项目结构

| 维度 | 说明 |
|---|---|
| 核心框架 | Vue 2 + Axios + Element UI（纯静态多页 H5，无构建打包步骤） |
| 视觉风格 | Apple iOS HIG 设计语言（`css/main.css` CSS 变量、430px 桌面端居中容器、毛玻璃导航与 Dock、自绘线性/实心 SVG 图标库 `js/icons.js`） |
| 通信封装 | `js/common.js` 统一 `/api` 前缀、Token 注入、401 跳转与 `Result` 自动解包；SSE 流式问答由 `js/ai-chat.js` 独立使用 `fetch` + `ReadableStream` 承载 |

```text
.
├── index.html / css/index.css             发现首页（分类宫格、精选横滑、热门瀑布流）
├── shop-list.html / css/shop-list.css     分类商户列表（胶囊切换、综合/人气/评分排序）
├── shop-detail.html / css/shop-detail.css 商户详情（横滑头图、普通券与秒杀券抢购）
├── blog-detail.html / css/blog-detail.css 探店笔记详情（图文正文、两级评论、本人编辑/删除）
├── blog-edit.html / css/blog-edit.css     发笔记 / 编辑笔记复用页（原图保护、商户选择）
├── ai-chat.html / css/ai-chat.css         AI 探店助手（SSE 流式打字机、轻量 Markdown、会话管理）
├── info.html / info-edit.html / other-info.html  个人主页（笔记卡片编辑/删除、关注流空页续拉、登出）与他人主页
├── login.html / login2.html               手机号验证码登录 / 密码登录
├── js/
│   ├── common.js                          Axios 拦截器与通用工具
│   ├── footer.js                          底部 5-Tab 毛玻璃导航组件（首页 / AI助手 / 发布 / 消息 / 我的）
│   ├── icons.js                           iOS 风格线性与实心 SVG 图标组件 <v-icon>
│   └── ai-chat.js                         SSE 流式客户端、XSS 安全 Markdown 渲染与 30 分钟本地暂存
└── docs/readme/                           README 完整操作 GIF 与三组高清实景截图
```

---

## 本地运行与 Nginx SSE 配置

1. 将本仓库目录托管在 Nginx 静态根目录（如 `html/hmdp`），监听 `8080` 端口并将 `/api` 反向代理至后端 `8081`。
2. **联调 AI 探店助手流式打字机效果时，必须在 Nginx 中为 SSE 接口关闭代理缓冲并延长超时**（放在通用 `location /api` 之前）：

```nginx
location = /api/ai/chat/stream {
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_pass_request_headers on;
    proxy_buffering off;
    proxy_cache off;
    chunked_transfer_encoding on;
    proxy_read_timeout 120s;
    proxy_send_timeout 120s;
    rewrite /api(/.*) $1 break;
    proxy_pass http://backend;
}

location = /api/ai/chat {
    default_type application/json;
    proxy_http_version 1.1;
    proxy_pass_request_headers on;
    proxy_read_timeout 120s;
    rewrite /api(/.*) $1 break;
    proxy_pass http://backend;
}
```

3. 启动后端服务与 Nginx 后，浏览器访问 `http://localhost:8080` 即可体验全部页面。
