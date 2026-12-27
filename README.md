<h1 align="center">Liquid Glass</h1>

<p align="center">
  <a href="https://www.halo.run/"><img alt="Halo 最低版本" src="https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjiewenhuang%2Ftheme-liquid-glass%2Fmain%2Ftheme.yaml&amp;query=%24.spec.requires&amp;label=Halo&amp;color=359568"></a>
  <a href="https://github.com/jiewenhuang/theme-liquid-glass/releases/latest"><img alt="最新正式版" src="https://img.shields.io/github/v/release/jiewenhuang/theme-liquid-glass?color=3973c6"></a>
  <a href="LICENSE"><img alt="GPL-3.0 许可证" src="https://img.shields.io/github/license/jiewenhuang/theme-liquid-glass?color=8364af"></a>
</p>

一款适用于 **Halo 2.28.1 及以上版本**的个人博客主题。桌面可以选单栏或双栏，手机自动切到单栏。浅色和深色模式各用一张壁纸，链接、菜单和按钮可以跟着壁纸换色。

[安装与升级](#安装与升级) · [主题设置](#主题设置) · [插件支持](#插件支持) · [页面预览](#页面预览) · [更多作品](#更多作品) · [更新日志](CHANGELOG.md)

![Liquid Glass 在桌面浅色模式和手机深色模式下的首页](docs/images/cover.webp)

封面来自 Halo 演示站，使用自定义风景壁纸。新安装时默认使用两张内置柔光壁纸。演示文章、账号、风景照片和插件均不随安装包分发。

## 安装与升级

1. 确认站点运行 Halo **2.28.1 或更高版本**。从 [最新正式版](https://github.com/jiewenhuang/theme-liquid-glass/releases/latest) 的 **Assets** 下载 `theme-liquid-glass-<版本号>.zip`，保留 ZIP 格式。
2. 在 Halo 控制台的「主题」中上传安装包，预览后启用 **Liquid Glass**。
3. 在「主题 → Liquid Glass → 设置」中选择首页布局、壁纸和页脚，保存后刷新站点。

已有安装时，先备份站点和主题配置，再通过原主题的升级入口上传新包。保留原有主题标识 `theme-liquid-glass`，升级前无需卸载。

<details>
<summary>只有仓库源码，如何生成安装包？</summary>

使用 Node.js 22.23.4 或更高版本和 pnpm，在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm run package
```

将生成的 `dist/theme-liquid-glass-1.0.0.zip` 上传到 Halo。GitHub 的「Download ZIP」和「Source code (zip)」都是源码包，需先完成构建。运行博客只需 Halo。

</details>

## 主题设置

| 想调整的内容 | 设置位置   | 使用建议                                                                                                       |
| ------------ | ---------- | -------------------------------------------------------------------------------------------------------------- |
| 首页内容     | 首页布局   | 默认单栏、极简介绍、横向图文。摄影博客可选纵向大图，随笔可选紧凑列表。介绍还可切换成沉浸型或直接隐藏。         |
| 个人资料     | 博主信息   | 填写昵称、头像、简介和社交链接。文章署名与作者归档读取 Halo 的实际作者资料。                                   |
| 右侧栏       | 侧栏       | 桌面双栏下，选择并拖动模块排序。可展示统计、热门文章、分类、标签、最新评论或公告等。                           |
| 明暗壁纸     | 外观       | 两张留空使用内置壁纸，只选一张则两种模式共用。建议从本站附件选择图片，方便浏览器提取主题色。                   |
| 阅读对比度   | 外观       | 背景细节多时可增加模糊和遮罩。需要更清晰的正文时开启「提高卡片对比度」。                                       |
| 版权与备案   | 页脚       | 可选玻璃卡片或简洁版权。ICP 和公安联网备案号、对应链接及公安备案图标均可分别设置。                             |
| 分享与收录   | SEO 与分享 | 先确认 Halo 外部访问地址，再按需开启规范地址、社交分享和文章结构化数据。已有插件输出同类信息时，保留默认关闭。 |

站名、副标题、明暗 Logo 和主菜单沿用 Halo 设置。主菜单没有菜单项时，内置导航会显示首页、归档、标签和分类。如果站点已删除全部菜单，请在「外观」中开启「使用内置导航」。

侧栏在窄于 1024 px 的视口中自动隐藏。勾选侧栏的「文章归档」后，会列出最近 12 个有文章的月份和各月的公开文章总数。文章目录按正文标题生成，没有标题时会隐藏目录入口。

## 插件支持

**站内搜索开箱即用。** 按 `⌘ K` 或 `Ctrl K` 搜索内容、分类和标签。评论由 Halo 评论插件提供，需在站点和对应的文章或独立页面中开启。

| 可选插件 | 验证版本 | 默认入口   | 功能                                     |
| -------- | -------- | ---------- | ---------------------------------------- |
| 瞬间     | 1.19.0   | `/moments` | 时间线、标签筛选、图片与音视频、详情评论 |
| 图库管理 | 2.1.2    | `/photos`  | 分组浏览、原图比例展示、相邻照片切换     |
| 链接管理 | 2.6.0    | `/links`   | 友链分组、评论、访客申请与审核           |

启用对应插件后，内置导航会显示插件入口。使用自定义菜单时，请在 Halo 菜单管理中添加所需链接。友链申请还需在插件里开启申请和访客提交。页脚的 RSS 入口随订阅插件启用。

## 页面预览

| [文章详情](docs/images/article.webp)                            | [深色阅读与目录](docs/images/reader.webp)                |
| --------------------------------------------------------------- | -------------------------------------------------------- |
| ![文章标题、作者、封面与右侧阅读工具](docs/images/article.webp) | ![阅读中展开目录，当前章节高亮](docs/images/reader.webp) |
| **[归档与年份筛选](docs/images/archive.webp)**                  | **[标签与文章数](docs/images/tags.webp)**                |
| ![按年份排列的文章日期和标题](docs/images/archive.webp)         | ![按文章数排序的标签页](docs/images/tags.webp)           |

[查看完整首页](docs/images/home.webp) · [查看搜索面板](docs/images/search.webp)

## 常见问题

**切换壁纸后颜色没有变化？** 在「外观」中确认主题色为「跟随壁纸」。跨域图片、灰度图片或取色失败时会使用中性色。也可以选择统一自定义，或为明暗模式分别指定颜色。

**为什么没有液态玻璃效果？** 检查「外观 → 启用液态玻璃与换色动效」。浏览器不支持 WebGL2、系统要求减少动态效果或透明度、开启高对比度卡片时，主题使用静态样式。文章链接和菜单仍可使用。

## 更多作品

<table>
  <thead>
    <tr>
      <th width="50%"><a href="https://www.jiewen.run/product/TinyTale-config">TinyTale 小程序</a></th>
      <th width="50%"><a href="https://www.jiewen.run/product/theme-baicha">白茶阅读室主题</a></th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><a href="https://www.jiewen.run/product/TinyTale-config"><img src="docs/images/tinytale.webp" alt="TinyTale 微信小程序码和手机界面预览"></a></td>
      <td><a href="https://www.jiewen.run/product/theme-baicha"><img src="docs/images/baicha.webp" alt="白茶阅读室的侧栏与首页布局"></a></td>
    </tr>
    <tr>
      <td>在微信里读博客、逛图库、留评论，随手发布瞬间。</td>
      <td>为长文阅读而设计，拖动模块编排作品、书架和相册。</td>
    </tr>
  </tbody>
</table>

## 开发与许可

[开发指南](docs/development.md) · [验收记录](docs/release-qa.md) · [反馈问题](https://github.com/jiewenhuang/theme-liquid-glass/issues)

主题采用 [GPL-3.0](LICENSE)。[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) 组件保留上游 [MIT 许可](src/components/liquid-glass/LICENSE)。
