<script setup lang="ts">
// 我的分享列表 /my/shares【需登录】
// 展示全部分享及访问、评论、投票统计，点击进入管理详情
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import PageWrapper from "@/components/layout/PageWrapper.vue";
import SketchBorder from "@/components/sketch/SketchBorder.vue";
import LinearButton from "@/components/sketch/LinearButton.vue";
import DualTextBlock from "@/components/sketch/DualTextBlock.vue";
import shareApi, { publicShareUrl, type MyShare } from "@/api/shareApi";

const router = useRouter();
const shares = ref<MyShare[]>([]);
const loading = ref(true);
const error = ref("");
const copiedId = ref<number | null>(null);

const hasShares = computed(() => shares.value.length > 0);

onMounted(load);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    shares.value = await shareApi.listMyShares();
  } catch (e) {
    error.value = (e as Error).message || "加载分享失败，请稍后再试";
  } finally {
    loading.value = false;
  }
}

async function copyLink(share: MyShare) {
  try {
    await navigator.clipboard.writeText(publicShareUrl(share.token));
    copiedId.value = share.id;
    window.setTimeout(() => {
      if (copiedId.value === share.id) copiedId.value = null;
    }, 2000);
  } catch {
    error.value = "复制失败，请手动复制链接";
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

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
</script>

<template>
  <PageWrapper title="我的分享">
    <div class="mx-auto w-full max-w-4xl">
      <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs font-light text-sketch-lineSub">
          分享出去后，朋友的意见只作参考，不会进入你的个人记忆。
        </p>
        <LinearButton size="sm" @click="router.push('/profile')">返回个人中心</LinearButton>
      </div>

      <!-- 加载中 -->
      <p v-if="loading" class="py-16 text-center text-sm font-light text-sketch-lineSub">
        正在加载分享…
      </p>

      <!-- 加载失败 -->
      <div v-else-if="error" class="py-16 text-center">
        <p class="text-sm font-light text-sketch-lineSub">{{ error }}</p>
        <LinearButton class="mt-4" size="sm" @click="load">重新加载</LinearButton>
      </div>

      <!-- 空状态 -->
      <div v-else-if="!hasShares" class="py-16 text-center">
        <DualTextBlock cn="还没有分享过决策" size="lg" />
        <p class="mt-3 text-sm font-light text-sketch-lineSub">
          在任意一条决策结果里点击「分享给朋友」，就能生成公开链接。
        </p>
        <LinearButton class="mt-6" size="md" @click="router.push('/')">去首页看看</LinearButton>
      </div>

      <!-- 分享列表 -->
      <div v-else class="space-y-6">
        <SketchBorder v-for="share in shares" :key="share.id" padding="1.5rem">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="border border-sketch-line/40 px-2 py-0.5 text-xs">
                {{ categoryLabel[share.category] || share.category }}
              </span>
              <span
                class="border px-2 py-0.5 text-xs"
                :class="
                  share.isActive
                    ? 'border-sketch-line/40 text-sketch-line'
                    : 'border-sketch-line/30 text-sketch-lineSub'
                "
              >
                {{ share.isActive ? "进行中" : "已关闭" }}
              </span>
              <span v-if="!share.allowComments" class="text-xs text-sketch-lineSub">评论已关闭</span>
            </div>
            <span class="text-xs text-sketch-lineSub font-en tracking-widest">
              {{ formatDate(share.createdAt) }}
            </span>
          </div>

          <p class="mt-3 text-base font-light leading-relaxed">
            {{ share.showQuestion ? share.question : "（分享时隐藏了纠结问题）" }}
          </p>
          <p class="mt-2 text-sm font-light leading-relaxed text-sketch-lineSub">
            {{ share.conclusion }}
          </p>

          <!-- 互动统计 -->
          <div class="mt-4 grid grid-cols-2 gap-2 text-center sketch-border-t pt-3">
            <div>
              <p class="text-lg font-light font-en">{{ share.visitCount }}</p>
              <p class="text-[10px] text-sketch-lineSub tracking-widest">访问</p>
            </div>
            <div>
              <p class="text-lg font-light font-en">{{ share.commentCount }}</p>
              <p class="text-[10px] text-sketch-lineSub tracking-widest">评论</p>
            </div>
          </div>

          <div class="mt-4 flex flex-wrap gap-3">
            <LinearButton size="sm" @click="copyLink(share)">
              {{ copiedId === share.id ? "已复制" : "复制链接" }}
            </LinearButton>
            <LinearButton size="sm" @click="router.push(`/my/shares/${share.id}`)">
              管理详情
            </LinearButton>
          </div>
        </SketchBorder>
      </div>
    </div>
  </PageWrapper>
</template>
