<script setup lang="ts">
// 公开分享页 /share/:token【免登录】
// 朋友查看分享者的决策快照，可匿名发表评论与一级回复
// 页面不读取任何登录态与个人记忆，身份仅用浏览器 visitorId
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageWrapper from "@/components/layout/PageWrapper.vue";
import LinearButton from "@/components/sketch/LinearButton.vue";
import DualTextBlock from "@/components/sketch/DualTextBlock.vue";
import ShareDecisionCard from "@/components/share/ShareDecisionCard.vue";
import ShareCommentList from "@/components/share/ShareCommentList.vue";
import ShareCommentInput from "@/components/share/ShareCommentInput.vue";
import shareApi, {
  ShareApiError,
  type PublicShare,
  type ShareCommentItem,
} from "@/api/shareApi";

const route = useRoute();
const router = useRouter();
const token = computed(() => String(route.params.token ?? ""));

const share = ref<PublicShare | null>(null);
const comments = ref<ShareCommentItem[]>([]);
const loading = ref(true);
const error = ref("");
const commentsError = ref("");
// 当前要回复的一级评论
const replyTo = ref<ShareCommentItem | null>(null);

onMounted(async () => {
  if (!token.value) {
    error.value = "分享链接不完整";
    loading.value = false;
    return;
  }
  try {
    share.value = await shareApi.getPublic(token.value);
    if (share.value.allowComments) await loadComments();
  } catch (e) {
    error.value =
      e instanceof ShareApiError && e.status === 404
        ? "分享不存在，或者分享者已经关闭了它。"
        : (e as Error).message || "打开分享失败，请稍后再试";
  } finally {
    loading.value = false;
  }
});

async function loadComments() {
  commentsError.value = "";
  try {
    comments.value = await shareApi.listComments(token.value);
  } catch (e) {
    commentsError.value = (e as Error).message || "评论加载失败，请稍后再试";
  }
}

function onReply(comment: ShareCommentItem) {
  replyTo.value = comment;
}

function onSubmitted(comment: ShareCommentItem) {
  comments.value.push(comment);
  if (share.value) share.value.commentCount += 1;
  replyTo.value = null;
}
</script>

<template>
  <PageWrapper full>
    <div class="mx-auto flex w-full max-w-3xl flex-1 flex-col">
      <!-- 顶部小标题：与结果页同一套标题样式 -->
      <div class="mb-8 flex items-end justify-between gap-4 sketch-border-b pb-3">
        <h1 class="text-3xl md:text-4xl font-light tracking-wide">朋友的纠结</h1>
        <span class="text-xs text-sketch-lineSub font-en tracking-widest pb-1 shrink-0">
          A FRIEND'S DECISION
        </span>
      </div>

      <!-- 加载中 -->
      <div v-if="loading" class="flex flex-1 items-center justify-center py-16">
        <p class="text-sm font-light text-sketch-lineSub">正在打开这个分享…</p>
      </div>

      <!-- 打不开 / 已关闭 -->
      <div v-else-if="error || !share" class="flex flex-1 flex-col items-center justify-center text-center">
        <DualTextBlock cn="这个分享打不开了" size="lg" />
        <p class="mt-3 text-sm font-light text-sketch-lineSub">{{ error }}</p>
        <LinearButton class="mt-6" size="lg" @click="router.push('/')">
          去试试自己的纠结
        </LinearButton>
      </div>

      <!-- 分享内容 -->
      <div v-else class="flex flex-col gap-8">
        <ShareDecisionCard :share="share" />

        <!-- 评论与回复 -->
        <div v-if="share.allowComments" class="sketch-border-t pt-6">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <DualTextBlock cn="朋友们的建议" size="sm" weight="normal" />
            <span class="text-xs text-sketch-lineSub font-light">
              共 {{ share.commentCount }} 条
            </span>
          </div>

          <p
            v-if="commentsError"
            class="mt-3 text-xs text-sketch-line border border-sketch-line/40 px-3 py-2"
          >
            {{ commentsError }}
            <button
              type="button"
              class="ml-2 underline underline-offset-2"
              @click="loadComments"
            >
              重新加载
            </button>
          </p>

          <div class="mt-4 space-y-5">
            <ShareCommentList
              v-if="comments.length"
              :comments="comments"
              @reply="onReply"
            />
            <p v-else class="text-base font-light text-sketch-lineSub">
              还没有人留言，说两句吧。
            </p>

            <ShareCommentInput
              :token="token"
              :reply-to="replyTo"
              @submitted="onSubmitted"
              @cancel-reply="replyTo = null"
            />
          </div>
        </div>
        <p v-else class="sketch-border-t pt-6 text-sm font-light text-sketch-lineSub">
          分享者关闭了评论。
        </p>

        <!-- 底部引导 -->
        <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
          <span class="text-xs text-sketch-lineSub font-light">
            该分享由「拍板大王」生成，不含分享者的个人信息。
          </span>
          <LinearButton size="md" @click="router.push('/')">
            我也有个纠结
          </LinearButton>
        </div>
      </div>
    </div>
  </PageWrapper>
</template>
