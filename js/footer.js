// 底部 Tab Bar（iOS 毛玻璃风格）。用法不变：<foot-bar :active-btn="1"></foot-bar>
Vue.component("footBar", {
  props: {
    activeBtn: { type: Number, default: 0 }
  },
  template: `
    <nav class="tabbar">
      <a :class="{on: activeBtn === 1}" href="/index.html">
        <v-icon :name="activeBtn === 1 ? 'home-fill' : 'home'" :size="26"></v-icon><span>首页</span>
      </a>
      <a :class="{on: activeBtn === 2}" href="javascript:void(0)" @click="todo('地图')">
        <v-icon :name="activeBtn === 2 ? 'map-fill' : 'map'" :size="26"></v-icon><span>地图</span>
      </a>
      <a class="pub" href="/blog-edit.html">
        <v-icon name="plus-fill" :size="26"></v-icon><span>发布</span>
      </a>
      <a :class="{on: activeBtn === 3}" href="javascript:void(0)" @click="todo('消息')">
        <v-icon :name="activeBtn === 3 ? 'message-fill' : 'message'" :size="26"></v-icon><span>消息</span>
      </a>
      <a :class="{on: activeBtn === 4}" href="/info.html">
        <v-icon :name="activeBtn === 4 ? 'user-fill' : 'user'" :size="26"></v-icon><span>我的</span>
      </a>
    </nav>
  `,
  methods: {
    todo(name) {
      if (this.$message) this.$message.info(name + "功能开发中");
    }
  }
});
