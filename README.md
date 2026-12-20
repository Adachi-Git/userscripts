# Userscripts

Adachi 的用户脚本（Tampermonkey / 油猴）合集，主要用于 [Bangumi](https://bgm.tv/)、[U2](https://u2.dmhy.org/) 与 [X](https://x.com/)。

## 脚本一览

| 目录 | 说明 | 脚本文件 |
|------|------|----------|
| [BangumiFriendRatings](./BangumiFriendRatings/) | bgm.tv 好友评分排行榜 | `Bangumi-Friend-Ratings-Leaderboard.user.js` |
| [U2TorrentFilter](./U2TorrentFilter/) | U2 站点按上传者/关键词过滤种子，附带数据导入导出脚本 | `U2TorrentFilter.user.js`、`ImportExportData.user.js` |
| [BangumiBatchItemRelation](./BangumiBatchItemRelation/) | 在 bgm.tv 条目页批量关联新条目关系 | `BatchItemRelation.user.js` |
| [BangumiDropdownReorder](./BangumiDropdownReorder/) | 将 bgm.tv 维基页面的下拉列表按首字母重排序 | `ReplaceDropdownListsForBangumi.js` |
| [BangumiCleaner](./BangumiCleaner/) | 清理 bgm.tv 的时间线/条目，批量删除回复 | `BangumiCleaner.user.js`、`BangumiCommentCleaner.user.js` |
| [BangumiLazyPreviewLink](./BangumiLazyPreviewLink/) | 自动替换站内链接为标题（懒加载预览） | `BangumiLazyPreview.user.js`、`BangumiLazyPreviewLinkForWiki.user.js` |
| [x-like-repost](./x-like-repost/) | X（Twitter）点赞后自动转帖，兼容新旧 UI | `x-like-repost.user.js` |

## 安装

1. 先安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）浏览器扩展
2. 打开对应子目录中的 `.user.js` 脚本，点击 GitHub 页面上的 **Raw** 按钮即可安装
3. 详细用法与更新说明见各子目录内的 `README.md`

> 部分脚本通过 [GreasyFork](https://greasyfork.org/) 发布并自动更新（见各脚本头部的 `@downloadURL`/`@updateURL`）。

## 许可证

各子目录为独立项目，均采用 MIT License（见各子目录 `LICENSE`）。
