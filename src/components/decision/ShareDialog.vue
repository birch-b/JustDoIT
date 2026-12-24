<script setup lang="ts">
// 分享设置弹窗：从结果页创建分享链接
// 只复制当前决策快照，不含个人记忆、历史记录与 Prompt
import { computed, onBeforeUnmount, ref, watch } from "vue";
import SketchBorder from "@/components/sketch/SketchBorder.vue";
import SketchCheckbox from "@/components/sketch/SketchCheckbox.vue";
import DualTextBlock from "@/components/sketch/DualTextBlock.vue";
import LinearButton from "@/components/sketch/LinearButton.vue";
import SharePoster from "@/components/share/SharePoster.vue";
import shareApi, { type MyShare } from "@/api/shareApi";

interface Props {
  open: boolean;
  sessionId: number;
}
const props = defineProps<Props>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "created", share: MyShare): void;
}>();

const creating = ref(false);
const error = ref("");
const created = ref<MyShare | null>(null);
const copied = ref(false);
const posterRef = ref<InstanceType<typeof SharePoster> | null>(null);

// 默认全部公开 / 开放评论；AI 结论固定展示（没有结论就不构成分享）
const options = ref({
  question: true,
  reason: true,
  comments: true,
});

const shareUrl = computed(() =>
  created.value
    ? `${window.location.origin}/share/${created.value.token}`
    : "",
);

// 海报上的问题：用户取消公开问题时用通用文案兜底
const posterQuestion = computed(() =>
  created.value && options.value.question ? created.value.question : "",
);

watch(
  () => props.open,
  (v) => {
    window.removeEventListener("keydown", onKey);
    if (!v) return;
    creating.value = false;
    error.value = "";
    copied.value = false;
    created.value = null;
    options.value = { question: true, reason: true, comments: true };
    window.addEventListener("keydown", onKey);
  },
);

onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

function close() {
  if (creating.value) return;
  window.removeEventListener("keydown", onKey);
  emit("close");
}

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape" && props.open && !creating.value) close();
}

function toggle(key: keyof typeof options.value) {
  options.value[key] = !options.value[key];
}

async function create() {
  if (creating.value || !props.sessionId) return;
  creating.value = true;
  error.value = "";
  try {
    const res = await shareApi.createShare({
      sessionId: props.sessionId,
      showQuestion: options.value.question,
      showConclusion: true,
      showReason: options.value.reason,
      allowComments: options.value.comments,
    });
    created.value = res;
    emit("created", res);
  } catch (e) {
    error.value = (e as Error).message || "创建分享失败，请稍后再试";
  } finally {
    creating.value = false;
  }
}

async function copyLink() {
  if (!shareUrl.value) return;
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 2000);
  } catch {
    error.value = "复制失败，请手动选中链接复制";
  }
}

/** 保存海报：canvas 导出 PNG 触发浏览器下载（微信内可长按图片保存） */
function downloadPoster() {
  const dataUrl = posterRef.value?.toDataURL();
  if (!dataUrl) return;
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = "拍板大王-分享.png";
  a.click();
}

</script>

<template>
  <Teleport to="body">
    <Transition name="sketch-dialog">
      <div
        v-if="open"
        class="fixed inset-0 z-[100] flex items-center justify-center px-6"
        role="dialog"
        aria-modal="true"
        aria-label="分享给朋友"
      >
        <div class="absolute inset-0 bg-sketch-line/35" @click="close" />

        <div class="sketch-dialog-card relative w-full max-w-md">
          <SketchBorder padding="1.75rem">
            <DualTextBlock cn="分享给朋友" size="sm" weight="normal" />
            <p class="mt-2 text-xs font-light leading-relaxed text-sketch-lineSub">
              分享的是当前结果的快照，不包含你的记忆、历史记录和其他个人信息。
            </p>

            <!-- 创建前：公开范围设置 -->
            <div v-if="!created" class="mt-5 space-y-3">
              <div
                class="flex items-center gap-3 cursor-pointer select-none"
                @click="toggle('question')"
              >
                <SketchCheckbox
                  :model-value="options.question"
                  :size="18"
                  class="pointer-events-none"
                />
                <span class="text-sm font-light">展示纠结问题</span>
              </div>
              <div
                class="flex items-center gap-3 cursor-pointer select-none"
                @click="toggle('reason')"
              >
                <SketchCheckbox
                  :model-value="options.reason"
                  :size="18"
                  class="pointer-events-none"
                />
                <span class="text-sm font-light">展示 AI 的分析理由</span>
              </div>
              <div
                class="flex items-center gap-3 cursor-pointer select-none"
                @click="toggle('comments')"
              >
                <SketchCheckbox
                  :model-value="options.comments"
                  :size="18"
                  class="pointer-events-none"
                />
                <span class="text-sm font-light">允许匿名评论</span>
              </div>
              <p class="text-xs font-light text-sketch-lineSub">
                AI 结论会随分享一起展示，之后也可以在「我的分享」里调整。
              </p>
            </div>

            <!-- 创建后：海报 + 链接 -->
            <div v-else class="mt-5 flex flex-col items-center">
              <SharePoster
                ref="posterRef"
                :url="shareUrl"
                :question="posterQuestion"
                class="w-full max-w-[230px]"
              />
              <p class="mt-3 text-xs font-light leading-relaxed text-sketch-lineSub text-center">
                朋友扫码或打开链接即可参与，无需注册。
                微信里可以长按海报保存图片。
              </p>
            </div>

            <p v-if="error" class="mt-4 text-xs text-sketch-line border border-sketch-line/40 px-3 py-2">
              {{ error }}
            </p>

            <div class="mt-6 flex flex-wrap justify-end gap-3">
              <template v-if="!created">
                <LinearButton size="sm" :disabled="creating" @click="close">
                  取消
                </LinearButton>
                <LinearButton size="sm" :disabled="creating" @click="create">
                  {{ creating ? "生成中…" : "生成分享链接" }}
                </LinearButton>
              </template>
              <template v-else>
                <LinearButton size="sm" @click="downloadPoster">保存图片</LinearButton>
                <LinearButton size="sm" @click="copyLink">
                  {{ copied ? "已复制" : "复制链接" }}
                </LinearButton>
                <LinearButton size="sm" @click="close">完成</LinearButton>
              </template>
            </div>
          </SketchBorder>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sketch-dialog-card {
  background: theme("colors.sketch.bg");
}
.sketch-dialog-enter-active,
.sketch-dialog-leave-active {
  transition: opacity 0.2s ease;
}
.sketch-dialog-enter-active .sketch-dialog-card,
.sketch-dialog-leave-active .sketch-dialog-card {
  transition:
    transform 0.25s cubic-bezier(0.2, 0.7, 0.2, 1),
    opacity 0.2s ease;
}
.sketch-dialog-enter-from,
.sketch-dialog-leave-to {
  opacity: 0;
}
.sketch-dialog-enter-from .sketch-dialog-card,
.sketch-dialog-leave-to .sketch-dialog-card {
  transform: scale(0.94) translateY(6px);
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .sketch-dialog-enter-active,
  .sketch-dialog-leave-active,
  .sketch-dialog-enter-active .sketch-dialog-card,
  .sketch-dialog-leave-active .sketch-dialog-card {
    transition: none;
  }
}
</style>
