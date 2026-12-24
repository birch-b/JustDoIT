// 决策分享接口封装层：公开页面全部免登录（匿名评论 / 投票）
// 与个人记忆链路完全隔离：这里拿到的朋友意见不会进入 Agent 上下文
import { authRequest } from "./http";

const BASE_URL = "/api/shares";

/** 分享接口错误：status 用于区分 404（已关闭）与其他失败 */
export class ShareApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ShareApiError";
    this.status = status;
  }
}

/** 公开分享内容（字段按分享者开关返回，关闭的字段不存在） */
export interface PublicShare {
  token: string;
  category: string;
  allowComments: boolean;
  visitCount: number;
  createdAt: string;
  commentCount: number;
  question?: string;
  conclusion?: string;
  minAction?: string;
  persuadeText?: string;
}

export interface ShareCommentItem {
  id: number;
  parentId: number | null;
  nickname: string;
  content: string;
  createdAt: string;
}

/** 分享者视角的分享详情（本人可见全部快照与最终决定） */
export interface MyShare {
  id: number;
  token: string;
  sessionId: number;
  question: string;
  conclusion: string;
  persuadeText: string;
  minAction: string;
  category: string;
  showQuestion: boolean;
  showConclusion: boolean;
  showReason: boolean;
  allowComments: boolean;
  isActive: boolean;
  finalDecision: string | null;
  helpfulness: string | null;
  finalDecisionAt: string | null;
  visitCount: number;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
}

/** 管理详情 = 分享详情 + 全部正常评论 */
export interface ManagedShare extends MyShare {
  comments: ShareCommentItem[];
}

/** 创建分享时的公开范围与互动开关 */
export interface CreateShareBody {
  sessionId: number;
  showQuestion: boolean;
  showConclusion: boolean;
  showReason: boolean;
  allowComments: boolean;
}

/** 公开分享地址（不含用户 ID 等可枚举信息，只有随机 Token） */
export function publicShareUrl(token: string): string {
  return `${window.location.origin}/share/${token}`;
}

/** 公开请求：错误信息透传后端 message，401/5xx 不特殊处理（公开页自行提示） */
async function publicRequest<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new Error("无法连接服务器，请确认后端已启动");
  }
  const data = (await res.json().catch(() => null)) as
    | (T & { message?: string | string[] })
    | null;
  if (!res.ok) {
    const msg = data?.message;
    throw new ShareApiError(
      Array.isArray(msg) ? msg.join("；") : msg || `请求失败 ${res.status}`,
      res.status,
    );
  }
  return data as T;
}

export const shareApi = {
  /** 公开分享内容：GET /shares/:token（每次打开累加访问数） */
  getPublic(token: string): Promise<PublicShare> {
    return publicRequest<PublicShare>(`${BASE_URL}/${encodeURIComponent(token)}`);
  },

  /** 评论列表：GET /shares/:token/comments */
  listComments(token: string): Promise<ShareCommentItem[]> {
    return publicRequest<ShareCommentItem[]>(
      `${BASE_URL}/${encodeURIComponent(token)}/comments`,
    );
  },

  /** 发表评论 / 一级回复：POST /shares/:token/comments */
  createComment(
    token: string,
    body: {
      visitorId: string;
      nickname?: string;
      content: string;
      parentId?: number;
    },
  ): Promise<ShareCommentItem> {
    return publicRequest<ShareCommentItem>(
      `${BASE_URL}/${encodeURIComponent(token)}/comments`,
      { method: "POST", body: JSON.stringify(body) },
    );
  },

  /** 创建分享：POST /shares（需登录，只能分享自己的会话） */
  createShare(body: CreateShareBody): Promise<MyShare> {
    return authRequest<MyShare>(BASE_URL, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  /** 我的分享列表：GET /shares/my（需登录） */
  listMyShares(): Promise<MyShare[]> {
    return authRequest<MyShare[]>(`${BASE_URL}/my`);
  },

  /** 分享管理详情（含全部评论）：GET /shares/:id/detail（需登录 + 归属校验） */
  getManagedShare(id: number): Promise<ManagedShare> {
    return authRequest<ManagedShare>(`${BASE_URL}/${id}/detail`);
  },

  /** 修改分享设置：PATCH /shares/:id */
  updateShare(
    id: number,
    patch: Partial<
      Pick<
        MyShare,
        | "showQuestion"
        | "showConclusion"
        | "showReason"
        | "allowComments"
        | "isActive"
      >
    >,
  ): Promise<MyShare> {
    return authRequest<MyShare>(`${BASE_URL}/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  /** 删除分享：DELETE /shares/:id（评论一并删除） */
  deleteShare(id: number): Promise<{ deleted: boolean }> {
    return authRequest<{ deleted: boolean }>(`${BASE_URL}/${id}`, {
      method: "DELETE",
    });
  },

  /** 分享者删除评论：DELETE /shares/:id/comments/:commentId */
  deleteComment(id: number, commentId: number): Promise<{ deleted: boolean }> {
    return authRequest<{ deleted: boolean }>(
      `${BASE_URL}/${id}/comments/${commentId}`,
      { method: "DELETE" },
    );
  },

  /** 提交 / 修改最终决定：POST /shares/:id/final-decision */
  submitFinalDecision(
    id: number,
    body: { finalDecision: string; helpfulness?: "change" | "stick" | "none" },
  ): Promise<MyShare> {
    return authRequest<MyShare>(`${BASE_URL}/${id}/final-decision`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};

export default shareApi;
