// 评论对外返回结构：绝不暴露 visitorId 等匿名身份信息
export interface ShareCommentRes {
  id: number;
  parentId: number | null;
  nickname: string;
  content: string;
  createdAt: Date;
}
