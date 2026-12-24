<script setup lang="ts">
// 分享管理详情 /my/shares/:id【需登录】
// 查看分享快照与朋友意见、删除评论、调整公开范围、关闭分享、填写最终决定
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageWrapper from "@/components/layout/PageWrapper.vue";
import SketchBorder from "@/components/sketch/SketchBorder.vue";
import SketchCheckbox from "@/components/sketch/SketchCheckbox.vue";
import SketchConfirmDialog from "@/components/sketch/SketchConfirmDialog.vue";
import DualTextBlock from "@/components/sketch/DualTextBlock.vue";
import LinearButton from "@/components/sketch/LinearButton.vue";
import ShareCommentList from "@/components/share/ShareCommentList.vue";
import FinalDecisionForm from "@/components/share/FinalDecisionForm.vue";
import shareApi, {
  publicShareUrl,
  type ManagedShare,
  type ShareCommentItem,
} from "@/api/shareApi";

const route = useRoute();
const router = useRouter();
const shareId = computed(() => Number(route.params.id));

const share = ref<ManagedShare | null>(null);
const loading = ref(true);
const error = ref("");
const actionError = ref("");

const settings = ref({
  showQuestion: true,
  showReason: true,
  allowComments: true,
});
const savingSettings = ref(false);
const settingsTip = ref("");
const removingCommentId = ref<number | null>(null);
const confirmingDelete = ref(false);
const deleting = ref(false);
const copied = ref(false);

onMounted(load);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    share.value = await shareApi.getManagedShare(shareId.value);
    syncSettings();
  } catch (e) {
    error.value = (e as Error).message || "加载分享失败，请稍后再试";
  } finally {
    loading.value = false;
  }
}

function syncSettings() {
  if (!share.value) return;
  settings.value = {
    showQuestion: share.value.showQuestion,
    showReason: share.value.showReason,
    allowComments: share.value.allowComments,
  };
}

function toggle(key: keyof typeof settings.value) {
  settings.value[key] = !settings.value[key];
}

async function saveSettings() {
  if (!share.value || savingSettings.value) return;
  savingSettings.value = true;
  actionError.value = "";
  settingsTip.value = "";
  try {
    const res = await shareApi.updateShare(shareId.value, settings.value);
    Object.assign(share.value, res);
    settingsTip.value = "已保存";
  } catch (e) {
    actionError.value = (e as Error).message || "保存失败，请稍后再试";
  } finally {
    savingSettings.value = false;
  }
}

async function toggleActive() {
  if (!share.value) return;
  actionError.value = "";
  try {
    const res = await shareApi.updateShare(shareId.value, {
      isActive: !share.value.isActive,
    });
    Object.assign(share.value, res);
  } catch (e) {
    actionError.value = (e as Error).message || "操作失败，请稍后再试";
  }
}

async function copyLink() {
  if (!share.value) return;
  try {
    await navigator.clipboard.writeText(publicShareUrl(share.value.token));
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 2000);
  } catch {
    actionError.value = "复制失败，请手动复制链接";
  }
}

async function removeComment(comment: ShareCommentItem) {
  if (!share.value || removingCommentId.value !== null) return;
  removingCommentId.value = comment.id;
  actionError.value = "";
  try {
    await shareApi.deleteComment(shareId.value, comment.id);
    const removedCount =
      comment.parentId === null
        ? share.value.comments.filter(
            (c) => c.id === comment.id || c.parentId === comment.id,
          ).length
        : 1;
    share.value.comments = share.value.comments.filter((c) =>
      comment.parentId === null
        ? c.id !== comment.id && c.parentId !== comment.id
        : c.id !== comment.id,
    );
    share.value.commentCount = Math.max(0, share.value.commentCount - removedCount);
  } catch (e) {
    actionError.value = (e as Error).message || "删除评论失败，请稍后再试";
  } finally {
    removingCommentId.value = null;
  }
}

async function doDelete() {
  if (deleting.value) return;
  deleting.value = true;
  try {
    await shareApi.deleteShare(shareId.value);
    router.push("/my/shares");
  } catch (e) {
    actionError.value = (e as Error).message || "删除分享失败，请稍后再试";
    confirmingDelete.value = false;
  } finally {
    deleting.value = false;
  }
}

function onFinalSaved() {
  // 最终决定保存后刷新，保证更新时间和帮助程度同步
  void load();
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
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
  <PageWrapper title="分享管理">
    <div class="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <!-- 返回 + 状态 -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div v-if="share" class="flex flex-wrap items-center gap-2">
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
          <span class="text-xs text-sketch-lineSub font-en tracking-widest">
            创建于 {{ formatDate(share.createdAt) }}
          </span>
        </div>
        <LinearButton size="sm" @click="router.push('/my/shares')">
          返回我的分享
        </LinearButton>
      </div>

      <p v-if="actionError" class="text-xs text-sketch-line border border-sketch-line/40 px-3 py-2">
        {{ actionError }}
      </p>

      <!-- 加载中 / 加载失败 -->
      <p v-if="loading" class="py-16 text-center text-sm font-light text-sketch-lineSub">
        正在加载分享…
      </p>
      <div v-else-if="error" class="py-16 text-center">
        <p class="text-sm font-light text-sketch-lineSub">{{ error }}</p>
        <LinearButton class="mt-4" size="sm" @click="load">重新加载</LinearButton>
      </div>

      <template v-else-if="share">
        <!-- 决策快照 -->
        <SketchBorder padding="2rem">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <DualTextBlock cn="决策快照" size="sm" weight="normal" />
            <LinearButton size="sm" @click="copyLink">
              {{ copied ? "已复制" : "复制分享链接" }}
            </LinearButton>
          </div>

          <div class="mt-5">
            <div class="flex items-center gap-2">
              <DualTextBlock cn="纠结内容" size="sm" weight="normal" />
              <span v-if="!share.showQuestion" class="text-xs text-sketch-lineSub">（未公开）</span>
            </div>
            <p class="mt-2 text-base font-light leading-relaxed">{{ share.question }}</p>
          </div>

          <div class="mt-5">
            <DualTextBlock cn="AI 的结论" size="sm" weight="normal" />
            <p class="mt-2 text-lg md:text-xl font-light leading-tight">{{ share.conclusion }}</p>
            <p class="mt-2 text-sm font-light text-sketch-lineSub">最小行动：{{ share.minAction }}</p>
          </div>

          <div class="mt-5">
            <div class="flex items-center gap-2">
              <DualTextBlock cn="分析的理由" size="sm" weight="normal" />
              <span v-if="!share.showReason" class="text-xs text-sketch-lineSub">（未公开）</span>
            </div>
            <p class="mt-2 text-base font-light leading-relaxed">{{ share.persuadeText }}</p>
          </div>
        </SketchBorder>

        <!-- 分享数据 -->
        <SketchBorder padding="2rem">
          <DualTextBlock cn="分享数据" size="sm" weight="normal" />
          <div class="mt-4 grid grid-cols-2 gap-4 text-center">
            <div>
              <p class="text-3xl font-light font-en">{{ share.visitCount }}</p>
              <p class="mt-1 text-[10px] text-sketch-lineSub tracking-widest">访问</p>
            </div>
            <div>
              <p class="text-3xl font-light font-en">{{ share.commentCount }}</p>
              <p class="mt-1 text-[10px] text-sketch-lineSub tracking-widest">评论</p>
            </div>
          </div>
        </SketchBorder>

        <!-- 分享设置 -->
        <SketchBorder padding="2rem">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <DualTextBlock cn="分享设置" size="sm" weight="normal" />
            <LinearButton size="sm" @click="toggleActive">
              {{ share.isActive ? "关闭分享" : "重新开启" }}
            </LinearButton>
          </div>
          <p class="mt-2 text-xs font-light leading-relaxed text-sketch-lineSub">
            关闭后外部链接立即无法打开，评论也会停止；重新开启可恢复访问。
          </p>

          <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              class="flex items-center gap-3 cursor-pointer select-none"
              @click="toggle('showQuestion')"
            >
              <SketchCheckbox
                :model-value="settings.showQuestion"
                :size="18"
                class="pointer-events-none"
              />
              <span class="text-sm font-light">公开纠结问题</span>
            </div>
            <div
              class="flex items-center gap-3 cursor-pointer select-none"
              @click="toggle('showReason')"
            >
              <SketchCheckbox
                :model-value="settings.showReason"
                :size="18"
                class="pointer-events-none"
              />
              <span class="text-sm font-light">公开分析理由</span>
            </div>
            <div
              class="flex items-center gap-3 cursor-pointer select-none"
              @click="toggle('allowComments')"
            >
              <SketchCheckbox
                :model-value="settings.allowComments"
                :size="18"
                class="pointer-events-none"
              />
              <span class="text-sm font-light">允许朋友评论</span>
            </div>
          </div>
          <p class="mt-3 text-xs font-light text-sketch-lineSub">
            AI 结论始终会展示；关闭评论后，已发布的评论仍保留在管理页。
          </p>

          <div class="mt-4 flex flex-wrap items-center gap-3">
            <LinearButton size="sm" :disabled="savingSettings" @click="saveSettings">
              {{ savingSettings ? "保存中…" : "保存设置" }}
            </LinearButton>
            <span v-if="settingsTip" class="text-xs text-sketch-lineSub font-light">
              {{ settingsTip }}
            </span>
          </div>
        </SketchBorder>

        <!-- 朋友的意见 -->
        <SketchBorder padding="2rem">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <DualTextBlock cn="朋友的意见" size="sm" weight="normal" />
            <span class="text-xs text-sketch-lineSub font-light">
              共 {{ share.commentCount }} 条
            </span>
          </div>
          <p class="mt-2 text-xs font-light leading-relaxed text-sketch-lineSub">
            这些内容只在这里展示，不会写入你的个人记忆，也不会影响下一次 AI 决策。
          </p>

          <div class="mt-4">
            <ShareCommentList
              v-if="share.comments.length"
              :comments="share.comments"
              deletable
              :allow-reply="false"
              :removing-id="removingCommentId"
              @remove="removeComment"
            />
            <p v-else class="text-base font-light text-sketch-lineSub">
              还没有朋友留言。
            </p>
          </div>
        </SketchBorder>

        <!-- 最终决定 -->
        <SketchBorder padding="2rem">
          <FinalDecisionForm
            :share-id="share.id"
            :initial-decision="share.finalDecision"
            :initial-helpfulness="share.helpfulness"
            :final-decision-at="share.finalDecisionAt"
            @saved="onFinalSaved"
          />
        </SketchBorder>

        <!-- 删除分享 -->
        <div class="flex justify-end pt-1">
          <button
            type="button"
            class="text-sm font-light text-sketch-lineSub hover:text-sketch-line transition-colors"
            @click="confirmingDelete = true"
          >
            删除这条分享
          </button>
        </div>
      </template>
    </div>

    <SketchConfirmDialog
      :open="confirmingDelete"
      title="删除分享"
      message="分享链接与朋友评论将一并删除且不可恢复。你的原始决策记录不受影响。"
      confirm-text="确认删除"
      :loading="deleting"
      @confirm="doDelete"
      @cancel="confirmingDelete = false"
    />
  </PageWrapper>
</template>
