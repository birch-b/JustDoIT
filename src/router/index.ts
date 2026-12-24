// vue-router 4 路由配置
import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { useUserStore } from "@/store/userStore";

const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "dashboard",
    component: () => import("@/views/Dashboard.vue"),
    meta: { title: "JUST DO IT | 试一下呢" },
  },
  {
    path: "/task-create",
    name: "task-create",
    component: () => import("@/views/TaskCreate.vue"),
    meta: { title: "新的纠结 | New Decision" },
  },
  {
    path: "/session/:id",
    name: "session",
    component: () => import("@/views/SessionResult.vue"),
    meta: { title: "Agent 结果 | Agent Result" },
    props: true,
  },
  {
    // 公开分享页：朋友免登录查看，可匿名评论与投票
    path: "/share/:token",
    name: "share",
    component: () => import("@/views/share/SharePage.vue"),
    meta: { title: "朋友的纠结 | A Friend's Decision" },
  },
  {
    // 历史详情已合并进会话页，旧链接永久重定向
    path: "/history/:id",
    redirect: (to) => ({ name: "session", params: { id: to.params.id } }),
  },
  {
    path: "/stats",
    name: "stats",
    component: () => import("@/views/Stats.vue"),
    meta: { title: "个人统计 | Stats", requiresAuth: true },
  },
  {
    path: "/keywords",
    name: "keywords",
    component: () => import("@/views/MemoryKeywords.vue"),
    meta: { title: "自我探索 | Self", requiresAuth: true },
  },
  {
    path: "/login",
    name: "login",
    component: () => import("@/views/Login.vue"),
    meta: { title: "登录 | Login" },
  },
  {
    path: "/register",
    name: "register",
    component: () => import("@/views/Register.vue"),
    meta: { title: "注册 | Register" },
  },
  {
    path: "/forgot-password",
    name: "forgot-password",
    component: () => import("@/views/ForgotPassword.vue"),
    meta: { title: "找回密码 | Reset Password" },
  },
  {
    path: "/profile",
    name: "profile",
    component: () => import("@/views/Profile.vue"),
    meta: { title: "个人中心 | Profile", requiresAuth: true },
  },
  {
    path: "/my/shares",
    name: "share-manage",
    component: () => import("@/views/share/ShareManagePage.vue"),
    meta: { title: "我的分享 | My Shares", requiresAuth: true },
  },
  {
    path: "/my/shares/:id",
    name: "share-detail",
    component: () => import("@/views/share/ShareDetailPage.vue"),
    meta: { title: "分享管理 | Share Detail", requiresAuth: true },
    props: true,
  },
  {
    path: "/admin",
    name: "admin",
    component: () => import("@/views/Admin.vue"),
    meta: { title: "后台管理 | Admin", requiresAuth: true, requiresAdmin: true },
  },
  {
    // 兜底路由：未匹配任何地址时显示 404 页
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: () => import("@/views/NotFound.vue"),
    meta: { title: "页面不存在 | Not Found" },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

// 登录守卫：首页 / 新决策 / 会话结果 / 登录 / 注册 / 忘记密码免登录（游客模式，数据只存浏览器）
router.beforeEach((to) => {
  const userStore = useUserStore();
  if (!userStore.currentUser) userStore.init();
  // 滑动过期：超过 24 小时未活跃则登出，否则刷新活跃时间戳
  const loggedIn = userStore.checkActivity();
  if (to.meta.requiresAuth && !loggedIn) {
    // 未登录/登录过期：带 redirect 回跳地址跳登录页，登录后原路返回
    return { name: "login", query: { redirect: to.fullPath } };
  }
  // 管理员页面：非 admin 角色跳回首页
  if (to.meta.requiresAdmin && userStore.currentUser?.role !== "admin") {
    return { name: "dashboard" };
  }
  // 已登录用户访问登录/注册/找回密码页，跳转到个人中心
  if (
    (to.name === "login" || to.name === "register" || to.name === "forgot-password") &&
    userStore.isLoggedIn
  ) {
    return { name: "profile" };
  }
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  if (title) document.title = title;
});

export default router;
