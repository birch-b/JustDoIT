<script setup lang="ts">
// 分享者最终决定表单：自己填写决定 + 朋友意见帮助程度
// 只记录本人主动提交的内容，不接入 Agent 记忆
import { ref, watch } from "vue";
import LinearButton from "@/components/sketch/LinearButton.vue";
import DualTextBlock from "@/components/sketch/DualTextBlock.vue";
import shareApi, { type MyShare } from "@/api/shareApi";

interface Props {
  shareId: number;
  initialDecision: string | null;
  initialHelpfulness: string | null;
  finalDecisionAt: string | null;
}
const props = defineProps<Props>();
const emit = defineEmits<{
  (e: "saved", share: MyShare): void;
}>();

const decision = ref(props.initialDecision ?? "");
const helpfulness = ref<string | null>(props.initialHelpfulness);
const saving = ref(false);
const error = ref("");
const savedTip = ref("");

watch(
  () => props.initialDecision,
  (v) => (decision.value = v ?? ""),
);
watch(
  () => props.initialHelpfulness,
  (v) => (helpfulness.value = v),
);

const options = [
  { value: "change", label: "改变了我原来的想法" },
  { value: "stick", label: "有帮助，但我还是坚持原来的想法" },
  { value: "none", label: "没有什么影响" },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

async function submit() {
  if (saving.value) return;
  const text = decision.value.trim();
  if (!text) {
    error.value = "写一句你的最终决定吧";
    return;
  }
  saving.value = true;
  error.value = "";
  savedTip.value = "";
  try {
    const res = await shareApi.submitFinalDecision(props.shareId, {
      finalDecision: text,
      helpfulness: (helpfulness.value as "change" | "stick" | "none") ?? undefined,
    });
    decision.value = res.finalDecision ?? text;
    savedTip.value = "已保存，可以随时修改";
    emit("saved", res);
  } catch (e) {
    error.value = (e as Error).message || "保存失败，请稍后再试";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div>
    <DualTextBlock cn="最后，你决定怎么做？" size="sm" weight="normal" />
    <textarea
      v-model="decision"
      class="sketch-input mt-3 w-full resize-none text-base"
      rows="3"
      maxlength="500"
      :disabled="saving"
      placeholder="只有你自己填写的决定，才会被记录下来"
    />

    <div class="mt-4">
      <p class="text-xs text-sketch-lineSub font-light">朋友的意见对你有帮助吗？</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <button
          v-for="opt in options"
          :key="opt.value"
          type="button"
          class="border px-3 py-1.5 text-sm font-light transition-colors"
          :class="
            helpfulness === opt.value
              ? 'border-sketch-line text-sketch-line'
              : 'border-sketch-line/40 text-sketch-lineSub hover:text-sketch-line'
          "
          :disabled="saving"
          @click="helpfulness = opt.value"
        >
          <span v-if="helpfulness === opt.value" class="mr-1">✓</span>
          {{ opt.label }}
        </button>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-3">
      <LinearButton size="sm" :disabled="saving" @click="submit">
        {{ saving ? "保存中…" : "保存最终决定" }}
      </LinearButton>
      <span v-if="savedTip" class="text-xs text-sketch-lineSub font-light">{{ savedTip }}</span>
      <span
        v-else-if="finalDecisionAt"
        class="text-xs text-sketch-lineSub font-en tracking-widest"
      >
        上次更新 {{ formatDate(finalDecisionAt) }}
      </span>
    </div>

    <p v-if="error" class="mt-3 text-xs text-sketch-line border border-sketch-line/40 px-3 py-2">
      {{ error }}
    </p>
  </div>
</template>
