<script setup lang="ts">
// 分享页评论输入：只采集正文，昵称由后端随机生成（不收集身份信息）
// 提交成功后由父组件追加到列表，这里只负责采集与错误提示
import { ref, watch } from "vue";
import LinearButton from "@/components/sketch/LinearButton.vue";
import { getVisitorId } from "@/utils/visitorId";
import shareApi, { type ShareCommentItem } from "@/api/shareApi";

interface Props {
  token: string;
  /** 当前要回复的一级评论；null 表示发表新评论 */
  replyTo: ShareCommentItem | null;
}
const props = defineProps<Props>();
const emit = defineEmits<{
  (e: "submitted", comment: ShareCommentItem): void;
  (e: "cancel-reply"): void;
}>();

const content = ref("");
const submitting = ref(false);
const error = ref("");

// 切换回复目标时清空错误提示，避免旧错误挂在新的回复上
watch(
  () => props.replyTo,
  () => {
    error.value = "";
  },
);

async function submit() {
  if (submitting.value) return;
  const text = content.value.trim();
  if (!text) {
    error.value = "写点什么再发送吧";
    return;
  }
  submitting.value = true;
  error.value = "";
  try {
    const saved = await shareApi.createComment(props.token, {
      visitorId: getVisitorId(),
      content: text,
      parentId: props.replyTo?.id,
    });
    emit("submitted", saved);
    content.value = "";
    emit("cancel-reply");
  } catch (e) {
    error.value = (e as Error).message || "评论失败，请稍后再试";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div>
    <!-- 回复目标提示 -->
    <div
      v-if="replyTo"
      class="mb-3 flex flex-wrap items-center gap-2 text-xs text-sketch-lineSub font-light"
    >
      <span>正在回复 @{{ replyTo.nickname }}</span>
      <button
        type="button"
        class="text-sketch-line opacity-70 hover:opacity-100 transition-opacity"
        @click="emit('cancel-reply')"
      >
        取消
      </button>
    </div>

    <textarea
      v-model="content"
      class="sketch-input w-full resize-none text-base"
      rows="3"
      maxlength="500"
      :disabled="submitting"
      :placeholder="replyTo ? `回复 @${replyTo.nickname}……` : '说说你的看法，或者你会怎么选……'"
    />

    <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
      <span class="text-xs text-sketch-lineSub font-en">{{ content.length }}/500</span>
      <LinearButton size="sm" :disabled="submitting" @click="submit">
        {{ submitting ? "发送中…" : replyTo ? "发送回复" : "发表看法" }}
      </LinearButton>
    </div>

    <p v-if="error" class="mt-3 text-xs text-sketch-line border border-sketch-line/40 px-3 py-2">
      {{ error }}
    </p>
  </div>
</template>
