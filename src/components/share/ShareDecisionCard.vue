<script setup lang="ts">
// 分享页决策卡片：按分享者的公开范围渲染问题 / AI 结论 / 理由
// 字号与全站一致：结论用 text-lg md:text-xl font-light，正文 text-base font-light
import type { PublicShare } from "@/api/shareApi";
import SketchBorder from "@/components/sketch/SketchBorder.vue";
import DualTextBlock from "@/components/sketch/DualTextBlock.vue";

const categoryLabel: Record<string, string> = {
  work: "工作",
  study: "学习",
  life: "生活",
  shopping: "购物",
  health: "健康",
  social: "社交",
  finance: "财务理财",
  relationship: "情感关系",
  family: "家庭",
  other: "其他",
};

interface Props {
  share: PublicShare;
}
defineProps<Props>();
</script>

<template>
  <SketchBorder padding="2rem">
    <!-- 分类 + 匿名说明 -->
    <div class="flex flex-wrap items-center gap-3">
      <span class="border border-sketch-line/40 px-2 py-0.5 text-xs">
        {{ categoryLabel[share.category] || share.category }}
      </span>
      <span class="text-xs text-sketch-lineSub font-light">
        匿名分享 · 不包含任何个人信息
      </span>
    </div>

    <!-- 纠结内容 -->
    <div v-if="share.question" class="mt-5">
      <DualTextBlock cn="TA 的纠结" size="sm" weight="normal" />
      <p class="mt-2 text-base font-light leading-relaxed">
        {{ share.question }}
      </p>
    </div>

    <!-- AI 结论 + 最小行动 -->
    <div v-if="share.conclusion" class="mt-6">
      <DualTextBlock cn="AI 的结论" size="sm" weight="normal" />
      <p class="mt-2 text-lg md:text-xl font-light leading-tight">
        {{ share.conclusion }}
      </p>
      <p v-if="share.minAction" class="mt-3 text-sm font-light text-sketch-lineSub leading-relaxed">
        最小行动：{{ share.minAction }}
      </p>
    </div>

    <!-- AI 的分析理由 -->
    <div v-if="share.persuadeText" class="mt-6 sketch-border-t pt-4">
      <DualTextBlock cn="分析的理由" size="sm" weight="normal" />
      <p class="mt-2 text-base font-light leading-relaxed">
        {{ share.persuadeText }}
      </p>
    </div>
  </SketchBorder>
</template>
