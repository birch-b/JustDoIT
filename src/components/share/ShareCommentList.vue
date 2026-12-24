<script setup lang="ts">
// 分享页评论列表：一级评论 + 一级回复（按 parentId 分组，不支持二级回复）
// 分享者管理页传入 deletable，可删除单条评论（一级评论会连同回复一起删除）
import { computed } from "vue";
import type { ShareCommentItem } from "@/api/shareApi";

interface Props {
  comments: ShareCommentItem[];
  deletable?: boolean;
  removingId?: number | null;
  /** 管理页只读，不提供回复入口 */
  allowReply?: boolean;
}
const props = withDefaults(defineProps<Props>(), {
  deletable: false,
  removingId: null,
  allowReply: true,
});
const emit = defineEmits<{
  (e: "reply", comment: ShareCommentItem): void;
  (e: "remove", comment: ShareCommentItem): void;
}>();

const repliesByParent = computed(() => {
  const map = new Map<number, ShareCommentItem[]>();
  for (const c of props.comments) {
    if (c.parentId === null) continue;
    const list = map.get(c.parentId) ?? [];
    list.push(c);
    map.set(c.parentId, list);
  }
  return map;
});

const topComments = computed(() =>
  props.comments.filter((c) => c.parentId === null),
);

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
</script>

<template>
  <div class="space-y-5">
    <div
      v-for="item in topComments"
      :key="item.id"
      class="sketch-border-t pt-4"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <span class="text-sm font-light">{{ item.nickname }}</span>
        <span class="text-xs text-sketch-lineSub font-en tracking-widest">
          {{ formatTime(item.createdAt) }}
        </span>
      </div>
      <p class="mt-2 text-base font-light leading-relaxed whitespace-pre-wrap break-words">
        {{ item.content }}
      </p>
      <div class="mt-2 flex items-center gap-4">
        <button
          v-if="allowReply"
          type="button"
          class="text-xs text-sketch-lineSub font-light hover:text-sketch-line transition-colors"
          @click="emit('reply', item)"
        >
          回复
        </button>
        <button
          v-if="deletable"
          type="button"
          class="text-xs text-sketch-lineSub font-light hover:text-sketch-line transition-colors disabled:opacity-40"
          :disabled="removingId === item.id"
          @click="emit('remove', item)"
        >
          {{ removingId === item.id ? "删除中…" : "删除" }}
        </button>
      </div>

      <!-- 一级回复 -->
      <div
        v-if="repliesByParent.get(item.id)?.length"
        class="mt-3 pl-3 sketch-border-l space-y-4"
      >
        <div v-for="reply in repliesByParent.get(item.id)" :key="reply.id">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <span class="text-sm font-light">{{ reply.nickname }}</span>
            <span class="text-xs text-sketch-lineSub font-en tracking-widest">
              {{ formatTime(reply.createdAt) }}
            </span>
          </div>
          <p class="mt-1.5 text-base font-light leading-relaxed whitespace-pre-wrap break-words">
            {{ reply.content }}
          </p>
          <button
            v-if="deletable"
            type="button"
            class="mt-1 text-xs text-sketch-lineSub font-light hover:text-sketch-line transition-colors disabled:opacity-40"
            :disabled="removingId === reply.id"
            @click="emit('remove', reply)"
          >
            {{ removingId === reply.id ? "删除中…" : "删除" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
