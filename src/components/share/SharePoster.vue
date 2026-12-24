<script setup lang="ts">
// 分享海报：Canvas 手绘风卡片（奶米底 + 深棕描边），含问题摘要与二维码
// 朋友扫码或访问链接即可进入分享页；通过暴露的 toDataURL 供父组件保存图片
import { onMounted, ref, watch } from "vue";
import QRCode from "qrcode";

interface Props {
  /** 分享链接（生成二维码的内容） */
  url: string;
  /** 纠结问题；为空表示分享者未公开问题，海报写通用文案 */
  question?: string;
}
const props = withDefaults(defineProps<Props>(), { question: "" });

const canvasRef = ref<HTMLCanvasElement | null>(null);
// 绘制完成后转成 img 展示：canvas 在微信里无法长按保存，图片才行
const imgUrl = ref("");

// 与全站色板一致（tailwind sketch 色）
const COLOR_BG = "#FFF2E1";
const COLOR_LINE = "#634442";
const COLOR_SUB = "rgba(99,68,66,0.65)";
const FONT = `"Noto Serif SC", "Georgia", serif`;

const W = 750;
const H = 1000;

/** 文本自动换行，超出行数截断加省略号 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (ch === "\n" || ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line);
      line = ch === "\n" ? "" : ch;
      if (lines.length === maxLines) break;
    } else {
      line += ch;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && line && lines[maxLines - 1] !== line) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 1)) + "…";
  }
  return lines;
}

/** 手绘波浪分隔线（与 .sketch-input 的波浪笔触一致） */
function drawWavyLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
) {
  ctx.save();
  ctx.strokeStyle = COLOR_LINE;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  const seg = 60;
  for (let x = x1; x < x2; x += seg) {
    const end = Math.min(x + seg, x2);
    const mid = (x + end) / 2;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mid, y + (x / seg % 2 === 0 ? -3 : 3), end, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** 双线手绘外框：两个略微旋转的描边矩形 */
function drawFrame(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = COLOR_LINE;
  ctx.lineWidth = 2.5;
  const rects: Array<[number, number, number, number, number]> = [
    [26, 26, W - 52, H - 52, -0.003],
    [38, 38, W - 76, H - 76, 0.004],
  ];
  for (const [x, y, w, h, rot] of rects) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(rot);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.restore();
}

async function draw() {
  const canvas = canvasRef.value;
  if (!canvas || !props.url) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 等字体加载完成再绘制，避免海报回退到系统字体
  await document.fonts.ready;

  ctx.fillStyle = COLOR_BG;
  ctx.fillRect(0, 0, W, H);
  drawFrame(ctx);

  ctx.textAlign = "center";

  // 顶部品牌
  ctx.fillStyle = COLOR_SUB;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText("拍板大王 · JUST DO IT", W / 2, 112);

  // 问题区
  ctx.fillStyle = COLOR_SUB;
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText("朋友的纠结", W / 2, 190);

  ctx.fillStyle = COLOR_LINE;
  ctx.font = `500 34px ${FONT}`;
  const question = props.question.trim() || "我有一个纠结，想听听你的看法";
  const lines = wrapText(ctx, question, 590, 4);
  let y = 252;
  for (const line of lines) {
    ctx.fillText(line, W / 2, y);
    y += 52;
  }

  drawWavyLine(ctx, 150, 600, 468);

  // 邀请语
  ctx.fillStyle = COLOR_LINE;
  ctx.font = `500 30px ${FONT}`;
  ctx.fillText("帮我看看，AI 分析得对吗？", W / 2, 540);

  // 二维码（深棕点阵 + 奶米底，与海报一体）
  const qrDataUrl = await QRCode.toDataURL(props.url, {
    margin: 1,
    width: 300,
    errorCorrectionLevel: "M",
    color: { dark: COLOR_LINE, light: COLOR_BG },
  });
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });
  // 二维码外框
  const qrSize = 300;
  const qrX = (W - qrSize) / 2;
  const qrY = 576;
  ctx.save();
  ctx.strokeStyle = COLOR_LINE;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(qrX - 14, qrY - 14, qrSize + 28, qrSize + 28);
  ctx.restore();
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // 底部指引
  ctx.fillStyle = COLOR_SUB;
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText("扫码参与讨论 · 匿名评论无需注册", W / 2, 936);

  imgUrl.value = canvas.toDataURL("image/png");
}

onMounted(draw);
watch(() => [props.url, props.question], draw);

/** 导出 PNG 数据地址，供父组件触发下载 */
function toDataURL() {
  return imgUrl.value || canvasRef.value?.toDataURL("image/png") || "";
}

defineExpose({ toDataURL });
</script>

<template>
  <div class="w-full">
    <img
      v-if="imgUrl"
      :src="imgUrl"
      alt="分享海报：扫码参与讨论"
      class="w-full h-auto sketch-border bg-sketch-bg"
    />
    <!-- canvas 仅用于绘制，不直接展示 -->
    <canvas ref="canvasRef" :width="W" :height="H" class="hidden" />
  </div>
</template>
