# Liquid Glass 开发指南

[安装与使用](../README.md) · [本地开发](#开发) · [构建与打包](#构建与打包) · [验收记录](release-qa.md)

Liquid Glass 是一款面向 [Halo](https://www.halo.run/) 的个人博客主题，包含分离式导航、明暗两套柔光壁纸、可配置的文章列表和侧栏。Halo 服务端输出文章与菜单，React 按需加载导航的玻璃材质和菜单高亮。

**预览和验收都从 Halo 进入。** 本地地址为 <http://localhost:8090/>，控制台位于 <http://localhost:8090/console/>。Astro 开发服务负责更新模板和资源。

主题要求 **Halo 2.28.1 或更高版本**。本地 Compose 使用 `halohub/halo:2.28.1`。旧站点请先升级 Halo，再安装主题。详见[主题 API 变更日志](https://docs.halo.run/developer-guide/theme/api-changelog)。

官方主题开发指南：<https://docs.halo.run/developer-guide/theme/prepare>

## 文章阅读页

文章页使用 Halo 的标题、作者、发布日期、封面和正文。手写摘要显示为导语，自动摘要会省略。阅读时间按每分钟约 350 个中日韩文字或 220 个单词估算。

文章工具栏在桌面右侧竖排，窄屏时点顶部的省略号展开横向按钮组。目录按标题层级缩进，保留已有锚点。可在不需要收录的标题或容器上添加 `data-no-toc`。没有可用标题时隐藏目录。评论入口跟随 Halo 的评论开关和插件状态。

分享面板使用文章固定链接，二维码在浏览器端生成。支持 Web Share 的设备还可以打开系统分享。手机扫码时请使用手机可访问的站点域名。演示文章和评论设置保存在本地 Halo，安装主题包不会写入文章。

## 作者归档和错误页

点击文章列表的署名，或文章详情的头像和姓名，进入 [Halo 作者归档](https://docs.halo.run/developer-guide/theme/template-variables/author)。作者信息来自 Halo 用户资料，公开文章和分页由 Halo 提供。作者页沿用首页的文章列表样式，省略重复署名。头像为空或加载失败时显示姓名首字。

[通用错误模板](../src/pages/error/error.astro) 保留请求的 HTTP 状态码。404 和 403 各有对应提示，其他错误使用通用文案。读者可回到首页、打开站内搜索，或在浏览器有历史记录时返回上一页。模板不展示异常详情。

## SEO 与分享

在「主题设置 → SEO 与分享」中可分别启用以下功能。新安装时两项均默认关闭，已有插件提供同类标签时请保留对应开关为关闭状态。

- **规范地址与社交分享** 输出 canonical、Open Graph 和 Twitter Card。翻页链接使用当前页地址，分享图片优先采用内容封面或作者头像，其次使用站点 Logo。两者均为空时省略图片标签。标签详情页优先使用标签描述，留空时依次读取站点 SEO 描述和副标题。
- **文章结构化数据** 仅在文章详情页输出 BlogPosting JSON-LD，包括标题、规范地址、作者及发布时间等信息。

两项均使用 Halo 的外部访问地址，上线前请将它配置为公开域名。描述、关键词和站点抓取策略由 Halo 管理。错误页禁止收录，不输出分享信息或文章结构化数据。更多说明见 [Halo 主题 SEO 指南](https://docs.halo.run/developer-guide/theme/seo)。

## 分类和标签

[分类页](http://localhost:8090/categories) 按 Halo 分类树排列，标题旁显示顶层分类数。点击分类名所在行进入文章列表，点击右侧箭头展开子分类。手机端使用单列。

[标签页](http://localhost:8090/tags) 只展示有公开文章的标签。浏览器按文章数降序排列，数量相同的标签保持 Halo 返回的顺序。标签的 `#` 使用后台设置的颜色。每个标签保留 Halo 输出的链接，转场结束后，鼠标悬停或键盘聚焦的标签共享一个实时玻璃层。关闭动效时仍可点击普通链接。演示站的标签和文章关联保存在 Halo 数据库中。

## 站内搜索

点击导航里的搜索按钮，或按 `⌘ K` / `Ctrl K` 打开 [GlassSearch](../src/components/SiteSearch.tsx)。直接输入关键词可同时查找内容、分类和标签。留空稍等，点「内容」水滴可以浏览最近 8 篇文章。按 ↑ ↓ 选择结果，回车打开，Esc 依次清空关键词、退出筛选、关闭搜索。

全文检索调用 Halo 的 `POST /apis/api.halo.run/v1alpha1/indices/-/search`，每次最多取 20 条。分类和标签使用 Halo 公开接口返回的名称和别名匹配。无需安装搜索插件。若组件加载失败且已启用官方搜索插件，主题会打开插件的搜索窗口。评论仍由官方评论插件提供。

## 瞬间、图库和链接

以下页面读取 Halo 插件的数据。插件可分别安装，主题包不包含插件或演示内容。

| 插件     | 验证版本 | 预览入口                              | 布局和操作                                           |
| -------- | -------- | ------------------------------------- | ---------------------------------------------------- |
| 瞬间     | 1.19.0   | [瞬间](http://localhost:8090/moments) | 按时间排列，支持标签筛选、图片、音视频及详情评论     |
| 图库管理 | 2.1.2    | [图库](http://localhost:8090/photos)  | 按分组筛选，详情保留原图比例，可连续浏览和返回原分组 |
| 链接管理 | 2.6.0    | [链接](http://localhost:8090/links)   | 按分组排列，未分组站点单列为一组，支持评论和友链申请 |

主菜单没有菜单项时，主题显示首页、归档、标签、分类及已启用的插件入口。Halo 2.28.1 在站点完全没有菜单时调用 `menuFinder.getPrimary()` 会报错，此时可开启「外观 → 使用内置导航」跳过主菜单查询。使用自定义菜单的站点请在 Halo 菜单管理中按需加入 `/moments`、`/photos`、`/links`。桌面端超出的栏目收进「更多」，手机端在主菜单里展开。

筛选和分页由 Swup 局部更新，关闭 JavaScript 后仍可使用普通链接。友链申请需同时开启链接管理插件里的申请和访客提交开关。表单交由插件校验和审核。

运行 `pnpm test:halo` 可验证未安装插件的情况。要同时测试以上五个页面和友链申请开关，将表中版本对应的三个官方 JAR 保留原文件名放入同一目录，执行 `HALO_TEST_PLUGINS=/path/to/jars pnpm test:halo`。测试只使用独立的临时 Halo 容器。

## 模板与交互

Astro 负责把页面和组件编译成 HTML 文件。构建时保留 `th:text`、`th:if` 和 `th:replace` 等属性，Halo 在请求到达时读取文章、菜单和设置并渲染页面。浏览器端按需挂载 React 控件。维护主题时，应当从 Halo 地址验证最终效果。

遵循 [Halo 页面布局契约](https://docs.halo.run/developer-guide/theme/page-layout) 的插件可以通过 `layout :: html(head, content)` 复用主题的导航、壁纸和页脚。插件传入 `head` 时，主题保留其中的标题和样式。若 `head` 为 `null`，标题回退到站点名称。

## 技术栈

| 类别    | 说明                                                                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 运行时  | Halo 使用 **Thymeleaf** 渲染主题；模板变量与 Finder API 随 Halo 版本演进，请以[官方文档](https://docs.halo.run/developer-guide/theme/prepare)为准 |
| 预渲染  | **Astro 7.5.3**，开发模板写入 `templates/`，生产模板写入 `dist/templates/`                                                                        |
| UI 框架 | **React 19**（通过 `@astrojs/react` 集成，用于编写 Island 组件）                                                                                  |
| 样式    | **Tailwind CSS 4**，通过 `@tailwindcss/vite` 集成，入口为 `src/styles/global.css`                                                                 |
| 语言    | TypeScript（Astro 组件 frontmatter 支持）                                                                                                         |
| 包管理  | **pnpm workspace**                                                                                                                                |

## 编译与渲染流程

```
开发时                           ZIP 内的路径               Halo 运行时
─────────────────────────────    ──────────────────────    ──────────────────────────
src/pages/index.astro        →   templates/index.html  →   Thymeleaf 注入数据渲染
  Astro 组件 / slot / props         干净的 HTML +              th:text / th:if 生效
  React Island 组件                   Thymeleaf 属性原样          客户端 JS 激活 Island
```

**重要限制**：

- `slot`、`props` 是 Astro **编译期**的概念，Thymeleaf 运行时感知不到它们，也无法向 Astro 组件传递动态数据。
- 在 Astro 组件中可以直接写 `th:text`、`th:if`、`th:replace` 等 Thymeleaf 属性——Astro 会将其视为普通 HTML 属性原样输出，Thymeleaf 在运行时才会处理它们。
- React Island 组件（`client:*`）的数据来源是客户端（例如调用 Halo API），无法直接使用 Thymeleaf 的服务端变量。

## 目录结构

```
.
├── packages/
│   └── astro-halo/     # workspace：Integration、方言组件和物化器
├── src/
│   ├── pages/           # Astro 页面（编译为 templates/ 下的 HTML）
│   │   ├── index.astro
│   │   ├── layout.astro # 编译为 templates/layout.html，供插件页面使用
│   │   ├── post.astro
│   │   ├── category.astro
│   │   └── ...
│   ├── layouts/
│   │   └── Layout.astro # 全局布局组件
│   ├── components/
│   │   └── HomeSidebar.astro  # 首页可选侧栏
│   ├── scripts/         # 页面生命周期、壁纸取色与转场
│   └── styles/          # 全局样式
├── public/              # 原样复制到 templates/；静态资源应放在 public/assets/
│   ├── assets/          # 对应 Halo 规范要求的 templates/assets/
│   └── fragments/       # 纯 Thymeleaf 片段（不经 Astro 编译，直接输出）
├── i18n/                # Halo 读取的主题消息，随 ZIP 一起发布
├── templates/           # 本地 Halo 开发挂载
├── dist/
│   ├── templates/       # Astro 生产构建
│   └── *.zip            # pnpm run package 生成的安装包
├── LICENSE              # 随安装包分发的 GPL-3.0 全文
├── screenshot.png       # Halo 控制台展示的主题预览图
├── theme.yaml           # 主题元数据（必填）
├── settings.yaml        # 控制台主题设置表单
├── pnpm-workspace.yaml
├── docker-compose.yaml  # 本地 Halo 开发环境
├── docker-compose.preview.yaml  # 仅挂载 Halo 数据，验证安装包
├── workplace/           # Docker Compose 的 Halo 数据目录（已 gitignore）
├── astro.config.mjs
└── package.json
```

> **`templates/` 和 `dist/` 都由工具生成**，请修改 `src/` 和 `public/` 下的源文件。升级旧项目时，请将 `outDir` 改为 `"./dist/templates"`。开发输出与生产输出不能相同或互相嵌套。

## 首页布局与样式

在 Halo 控制台进入「主题 → Liquid Glass → 设置」，修改后保存并刷新站点。挂载开发时如有表单变更，先在控制台重新加载主题配置。

| 设置     | 选项                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------- |
| 首页布局 | 单栏（默认）或双栏。窄于 64rem 时固定单栏。介绍与列表独立切换                                                       |
| 首页介绍 | 极简型（默认）、沉浸型、内容型。第 2 页起省略介绍                                                                   |
| 文章列表 | 横向图文（默认右图，可换边）、纵向大图、紧凑列表。置顶文章保留原有字号，用书签标记                                  |
| 博主信息 | 昵称、头像、简介、社交链接。站名、副标题、明暗 Logo 和主菜单沿用 Halo 设置                                          |
| 外观     | 明暗壁纸、壁纸模糊与遮罩、主题色（跟随壁纸、统一自定义、明暗分别自定义）、高对比度卡片、液态玻璃与换色动效          |
| 页脚     | 玻璃卡片（默认）或简洁版权。卡片可填写版权补充文字，分别开关社交图标、RSS 订阅和回到顶部                            |
| 侧栏     | 默认显示博主信息、统计、热门文章、分类与标签。另可选最新文章、归档、最新评论、公告、自定义 HTML。支持多选和拖动排序 |

自定义 HTML 通过独立沙盒展示，脚本不会运行。热门文章按访问量排序，最新文章按发布时间排序，各取 5 篇。侧栏比视口长时，滚到最后一个模块后吸附。手机端仍可通过导航访问站点菜单。详细设计和后续计划见[主题规划](implementation-plan.md)。

首页列表、归档、分类、标签、侧栏与卡片式页脚使用相同的磨砂材质。文章和独立页面的底色不透明度为 84%，方便阅读长文。开启高对比度卡片或系统的减少透明度设置后，两种卡片都使用实色背景。

[归档](../src/pages/archives.astro)按年份倒序分组，整行日期和标题都可点击。右上角可筛选年份，按月链接和分页沿用 Halo 的路由。列表只渲染当前页。归档有多页或已筛选时，通过 `postFinder.archives(1, 0)` 读取完整归档索引，计算全年篇数并列出所有年份。

双栏首页启用「文章归档」后，侧栏从完整归档中选出最近 12 个有文章的月份，按月统计公开文章。Halo 会先按文章分页再分组，直接取前 12 篇会漏算跨页月份。

[站内转场](../src/scripts/transitions.ts) 由布局脚本直接创建一个 Swup 4 实例。Astro 编译模板，Halo 返回最终页面。保留这个入口便于在替换 `main#swup` 前后卸载和挂载 React 控件。无需再在 `astro.config.mjs` 注册 `@swup/astro`。导航、背景和页脚常驻。登录、用户中心、管理后台、下载和外链保留原生跳转。需要整页重载的链接可添加 `data-no-swup`。

新页面加载好后，正文和页脚通过 [View Transitions](../src/styles/transitions.css) 一起过渡。旧内容在原来的阅读位置淡出，新内容在 320 毫秒内淡入、轻微上移并逐渐清晰。浏览器前进和后退沿用相同的转场。浏览器不支持该接口时使用同样时长的 CSS 入场动画。页内锚点、浏览器自带的手势转场、明暗切换期间以及系统要求减少动态效果时均跳过正文转场。

- [Fragment](https://swup.js.org/plugins/fragment-plugin/) 处理首页翻页、归档筛选及翻页、同类分类或标签详情之间的切换。Halo 仍返回完整 HTML，Swup 只替换 `#list-heading`、`#list-results` 和 `#list-pagination`，保留玻璃卡片及筛选控件。旧列表淡出 65 毫秒，新列表入场 220 毫秒。跨栏目、进入文章或目标页结构不匹配时切换整个正文。
- [Scroll](https://swup.js.org/plugins/scroll-plugin/) 处理锚点和回顶。点击分页时并行请求新页面并滚回列表，筛选时保留当前位置。主题按浏览历史条目分别记录滚动位置，前进和后退时在新画面取样前恢复，重复访问同一网址也能回到各自的位置。
- [Preload](https://swup.js.org/plugins/preload-plugin/) 在悬停、聚焦和触摸站内链接时预载，最多同时发起两个请求。初始页面不重复请求。
- [Accessibility](https://swup.js.org/plugins/a11y-plugin/) 在换页后管理焦点、播报标题和页码，并尊重系统减少动态效果设置。
- [Head](https://swup.js.org/plugins/head-plugin/) 更新页面元信息，保留 React 注入的玻璃与明暗切换样式。

[全局样式](../src/styles/global.css) 按 [Tailwind 的 Astro 指南](https://tailwindcss.com/docs/installation/framework-guides/astro) 引入 Tailwind CSS 4。扫描范围为 `src/` 与 `public/fragments/`，工具类请写成完整字符串。`dark:` 由根元素的 `.dark` 类控制。`@/` 对应 `src/`，供 TSX 和 Astro 组件导入使用。

[Liquid Glass skill](../.agents/skills/liquid-glass/SKILL.md) 安装在仓库内，版本记录在 `skills-lock.json`。[上游文件](https://github.com/bilalgursen/liquid-glass/tree/b467fca70a57142a82e77e1bdaae4f7352e30537/src/components/liquid-glass) 原样保留在 `src/components/liquid-glass/`。安装包在 `templates/assets/` 中附带上游 MIT 许可。

- [MenuLens](../src/components/MenuLens.tsx) 在桌面使用 Clear 玻璃，手机展开菜单使用 Hybrid 增强对比。主菜单保留 Halo 链接与子菜单，用 GlassTabs 同款的 GlassLens 绘制滑块。滑块只读取 RGB，明暗底色都需使用不透明色。导航收起和返回时由 `followGlass` 跟踪 CSS 位移，保证停止滚动后仍能采样到最终位置的背景。
- [GlassControls](../src/components/GlassControls.tsx) 用 GlassButtonGroup 组合搜索、换色与账户入口。GlassSelect 读取 Halo 输出的分类、标签或归档年份链接，切换选项时交给 Swup 导航。关闭动效时使用原生链接和按钮。
- [分页](../public/fragments/pagination.html) 使用 Halo 提供的前后页链接。两侧的 GlassButton 分别对应上一页和下一页，首尾页禁用不可用的按钮。仅一页时隐藏分页。
- [明暗切换](../src/scripts/theme.ts) 按需加载 sweepPage。页面先向换色按钮聚拢约 620 毫秒，再回弹，光带从顶部扫过。[取样时](../src/scripts/sweep.ts)保持壁纸在正文下方，中文按实际换行绘制。壁纸跨域或尚未加载时只显示光带。系统启用减少动态效果、减少透明度或浏览器不支持所需特性时直接换色。
- [页脚](../src/components/SiteFooter.astro) 自动显示年份与站名。社交图标复用「博主信息 → 社交链接」。启用 Halo 订阅插件后，RSS 和回到顶部共用一个液态玻璃按钮组，只有一个操作时显示独立按钮。
- 在「主题设置 → 页脚」填写完整的 ICP 备案号、公安联网备案号，两种页脚样式都能显示。未填的项目自动隐藏。未指定链接时，ICP 指向工信部备案系统，公安联网备案按编号中的数字生成查询链接。也可以分别填写完整的 HTTP 或 HTTPS 地址，并上传公安备案图标。若已在 Halo 全局页脚注入相同信息，请只选一处配置。

## Halo 集成

- **富文本排版**由 [Halo 官方样式](https://docs.halo.run/developer-guide/theme/content-styles) 处理文章和独立页面的表格、任务清单和脚注等内容。[主题排版](../src/styles/content.css) 负责字号、行距和明暗配色。评论在正文外按需显示。可用[富文本样稿](rich-text.html) 在 Halo 中测试排版，安装主题时不会写入示例文章。
- **壁纸**在「外观」里分别选择「浅色壁纸」和「深色壁纸」。只填一项时两种模式共用，原有单图配置也继续生效。两项都留空时使用内置壁纸和默认配色。
- **壁纸模糊与遮罩**在「外观」中分别设置。模糊范围 0～24 px，默认 6 px。遮罩范围 0～100%，默认 15%，随明暗模式变换底色。设为 0 可单独关闭任一效果。两个设置对明暗壁纸同时生效，卡片磨砂保持 22 px。旧版「无、柔和、浓」在未指定遮罩百分比时继续生效。
- **主题色**默认「跟随壁纸」。浏览器分别从两张同源原图取色，切换模式时同步更新链接、导航选中态和按钮。建议使用本站附件，灰度图、跨域图片或取色失败时采用中性色。选择「统一自定义」可固定一种基色，选择「明暗分别自定义」可为每种模式指定基色。站名和文章数直接显示在壁纸上，遇到明暗混杂的照片时用文字阴影增强对比。
- **资源标识**。文章、独立页面、分类详情和标签详情通过 `_resourceReference` 在 `.page-shell` 上输出 `data-resource-group`、`data-resource-kind` 和 `data-resource-name`。例如，客户端插件可读取 `document.querySelector(".page-shell")?.dataset.resourceName`。首页和集合页没有对应属性。

### 国际化

根目录的 `i18n/default.properties` 提供中文兜底，`zh_CN.properties` 和 `en.properties` 提供简体中文和英文。新增固定文案时，在三个文件中添加同名键，在模板中通过 `th:text="#{posts.empty}"` 引用。访问 `/categories?language=en` 或 `/categories?language=zh-CN` 检查结果。文章、菜单和站点名称等内容的翻译由 Halo 和内容本地化插件提供。

## Halo 方言元素

普通 `th:*` 属性仍然直接写在 HTML/Astro 元素上；带冒号的元素通过 Integration 组件生成，规避 Astro 对 `<th:block>`、`<halo:comment>` 等源码语法的解析问题：

```astro
---
import {
  HaloBlock,
  HaloComment,
  HaloFooter,
} from "@halo-sigs/astro-halo/components";
---

<HaloBlock th:if="${posts.total > 0}">
  <article th:each="post : ${posts.items}">
    <h2 th:text="${post.spec.title}"></h2>
  </article>
</HaloBlock>

<HaloBlock th:if="${haloCommentEnabled}">
  <HaloComment
    group="content.halo.run"
    kind="Post"
    th:attr="name=${post.metadata.name}"
  />
</HaloBlock>

<HaloFooter />
```

可用组件包括：

- `HaloBlock` / `halo.block` → `th:block`
- `HaloComment` / `halo.comment` → `halo:comment`，要求 `group`、`kind` 以及静态或动态 `name`
- `HaloFooter` / `halo.footer` → `halo:footer`
- `HaloTag` / `halo.tag` → 任意经过校验的 `prefix:element-name` 插件标签

两套名称指向同一批组件。本项目默认使用 PascalCase 命名，便于 Astro 与编辑器识别；小写 namespace API 保留用于兼容和偏好选择。

Integration 只负责构建期方言桥接和开发期物化；路由、Finder API、认证、UC 和插件运行时仍全部由 Halo 负责。

## 开发

在克隆出的项目根目录安装依赖。测试未合并的版本时，先切换到对应分支。

```bash
git clone https://github.com/jiewenhuang/theme-liquid-glass.git ~/halo2-dev/themes/theme-liquid-glass
cd ~/halo2-dev/themes/theme-liquid-glass
pnpm install --frozen-lockfile
pnpm dev
```

根目录是 pnpm workspace，主题依赖本地 `packages/astro-halo`。当前要求 Node.js `>=22.23.4`，安装后可直接运行 `pnpm dev`，不再依赖 nodemon 或反复执行完整生产构建。

开发配置位于 `astro.config.mjs`：

```js
haloIntegration({
  dev: {
    materialize: true,
    output: "./templates",
    haloOrigins: ["http://localhost:8090"],
    publicOrigin: process.env.ASTRO_PUBLIC_ORIGIN,
    timeoutMs: 5_000,
  },
});
```

- `haloOrigins` 是浏览器访问 Halo 的 origin 列表，也是 Vite 精确允许的 CORS 来源。`8090` 只是当前 Halo 开发实例的示例端口，不是固定要求。
- 本地直连时，资源地址随 Astro 实际监听端口变化，例如 `pnpm dev --port 4322`。如需反向代理，在启动时设置 `ASTRO_PUBLIC_ORIGIN=https://astro.example.com pnpm dev`。显式的 `publicOrigin` 控制浏览器看到的资源地址和 WebSocket 默认值，监听地址仍由 Astro 管理。
- 首次启动时会同步公共文件并渲染全部固定页面。`timeoutMs` 限制单个页面的渲染时间。渲染或片段校验失败时暂停发布，修复后下一次相关修改会重试整批工作。首次同步成功前，日志会提示模板尚未就绪。
- 修改页面、布局或工作区组件时，插件沿 Vite SSR 模块依赖图查找受影响的页面。新增或删除页面会重新核对路由和输出文件。CSS 与纯客户端模块继续使用 Vite HMR。
- `public/` 的单个文件修改只同步该文件。首页、分类和标签共用 `public/fragments/post-list.html`。这三个页面与归档页共用 `public/fragments/pagination.html`。
- 动态路由（例如 `[slug].astro`）不会映射为 Halo 固定模板。开发服务会跳过 Astro 根级 `404.astro` 和 `500.astro`，同时提示对应的 Halo 路径。请按 [Halo 错误页面约定](https://docs.halo.run/developer-guide/theme/template-variables/error)在 `src/pages/error/404.astro` 或 `src/pages/error/500.astro` 编写模板。

Astro 提供 `astro dev --ignore-lock`，仅在确实需要并行启动第二个开发服务器时使用；常规开发保持一个实例即可。

### 使用已有的 Halo 环境

将整个主题目录放在 Halo 当前实例的 `themes/theme-liquid-glass/`，或 bind mount 到该位置，并在控制台安装、启用此主题。开发物化器不会替换 `templates/` 目录本身，因此挂载整个主题根目录或只挂载 `templates/` 都能持续看到更新。

建议关闭 Thymeleaf 缓存，以便 Halo 每次读取新模板。

```yaml
# application.yaml
spring:
  thymeleaf:
    cache: false
```

或通过环境变量：`SPRING_THYMELEAF_CACHE=false`。

### 使用 Docker Compose 启动 Halo

仓库内置 `docker-compose.yaml`，可快速拉起一个用于主题开发的 Halo 实例。该实例使用 H2 数据库，数据保存在 `workplace/`（已加入 `.gitignore`）。

Compose 会将当前项目挂载到 Halo 的 `themes/theme-liquid-glass/`。先在项目根目录运行 `pnpm dev`，等 Astro 生成 `templates/` 后，再用另一个终端启动 Halo。如果开发服务器已在运行，直接执行终端 B 的命令即可。

```bash
pnpm install --frozen-lockfile

# 终端 A：启动 Astro 并持续更新模板
pnpm dev

# 终端 B：启动 Halo
docker compose up -d
```

验证 ZIP 时，可用下方的 Compose 覆盖文件启动 Halo。它沿用同一份本地数据，只挂载 `workplace/`，主题完全由 Halo 管理。两种模式共用容器和端口，按需选择其中一种。此模式无需运行 `pnpm dev`。

```bash
pnpm run package
docker compose -f docker-compose.yaml -f docker-compose.preview.yaml up -d
```

打开 [Halo 控制台](http://localhost:8090/console/)，上传并启用 `dist/theme-liquid-glass-1.0.0.zip`。此后可用 `docker compose start` 重启现有容器。

首次使用工作区挂载时，按下列步骤启用主题。

1. 打开 <http://localhost:8090>，完成管理员初始化。
2. 进入 Console → 主题 → 切换主题 → 「未安装」，安装 `theme-liquid-glass` 并启用。
3. 在 Halo 站点预览主题。修改 Astro 页面后，`pnpm dev` 会更新 `templates/`，CSS 和纯客户端模块由 Vite 热更新。Compose 已通过环境变量 `SPRING_THYMELEAF_CACHE=false` 关闭 Thymeleaf 缓存。

常用命令：

```bash
docker compose logs -f halo   # 查看 Halo 日志
docker compose down           # 停止并删除容器，保留 workplace/ 数据
```

如需全新环境，请在单独的工作目录中启动空白实例。删除 `workplace/` 会丢失本地站点内容和配置。

注意事项：

- 首次使用工作区挂载前先运行 `pnpm dev`，确认日志出现 `Updated Halo templates`。
- 如果修改 Halo 的访问端口，请同步调整 Compose 中的 `ports`、`--halo.external-url` 和 `astro.config.mjs` 中的 `dev.haloOrigins`。同时运行多个主题的 Compose 实例时，请使用不同端口。
- 主题在容器内的目录名固定为 `theme-liquid-glass`，需与 `theme.yaml` 的 `metadata.name`（以及 `astro.config.mjs` 的 `base`）保持一致；重命名主题时也要同步修改 compose 的挂载目标。
- 该配置使用 H2 数据库，仅适合本地开发；生产环境请使用 PostgreSQL 等外部数据库。

## 构建与打包

```bash
pnpm build     # 仅构建生产模板
pnpm run package   # 重新构建、校验并打包
```

`pnpm build` 只写入 `dist/templates/`。`pnpm run package` 根据 `theme.yaml` 的 `metadata.name` 和 `spec.version` 生成 `dist/theme-liquid-glass-1.0.0.zip`。按照 [Halo 主题目录规范](https://docs.halo.run/developer-guide/theme/structure)，预览图 `screenshot.png` 与 `theme.yaml` 同在 ZIP 根目录。安装包还包含 `README.md`、`LICENSE`、`settings.yaml`、`i18n/*.properties` 和生产版 `templates/`。包内 README 的预览图和开发文档链接使用 `spec.repo` 对应的仓库，发布时指向对应标签，本地打包时指向 `main`。

打包时会检查预览图、`templates/index.html` 和 `templates/layout.html` 是否存在，以及 `i18n/default.properties` 是否存在且非空。检查失败会中止打包。可以保持 `pnpm dev` 运行。请将成功打包后生成的 ZIP 上传到 Halo 控制台，避免直接压缩工作区。

开发与生产都检查 `th:replace` 和 `th:insert` 中静态可确定的本地文件引用。例如引用 `~{fragments/post-list}` 时，必须有对应的 `fragments/post-list.html`。动态文件名、当前模板内的选择器和插件协议交给 Halo 解析。构建和打包还会拦截开发状态文件、Vite 客户端及开发标记。

### GitHub Release 自动打包

[打包工作流](../.github/workflows/release.yaml) 会在目标分支为 `main` 的 PR 上安装锁定依赖、执行 `pnpm run package` 并检查 ZIP 完整性。PR 只验证构建。单独推送标签或保存 Release 草稿都不会上传附件。

1. 发布前更新 `theme.yaml` 的 `spec.version` 和更新日志。可用 `HALO_RELEASE_TAG=v1.0.0 pnpm run package` 在本地检查版本并生成安装包，再按上文步骤在 Halo 验收。
2. 选择包含该工作流且已验收的提交，创建并发布 GitHub Release。标签必须与主题版本一致，允许加前缀 `v`。例如 `1.0.0` 和 `v1.0.0` 都对应 `spec.version: "1.0.0"`。预发布版本也需精确匹配，例如 `v1.0.0-rc.1` 对应 `1.0.0-rc.1`。
3. 发布后，在 Actions 中查看 **Halo theme package**。工作流从标签对应的源码重新打包，校验成功后将主题 ZIP 附加到该 Release 的 **Assets**。版本不符会中止打包，已有的同名附件不会被覆盖。默认只用仓库自带的 `GITHUB_TOKEN` 上传 GitHub 附件。

打包范围遵循 [Halo 构建与打包指南](https://docs.halo.run/developer-guide/theme/packaging)。本项目将生产模板放在 `dist/templates/`，因此上传时只选择 `dist/*.zip`。

### 可选的 Halo 应用市场自动发布

自动发布默认关闭。按 [Halo 官方发布指南](https://docs.halo.run/developer-guide/app-store/publish-app) 完成首次上架审核后，在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中依次配置以下三项。

| 类型     | 名称                    | 设置方法                                                                                                               |
| -------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Variable | `HALO_APP_ID`           | 填写 Halo 官网应用管理页面中该主题的应用 ID，格式为 `app-…`。                                                          |
| Secret   | `HALO_PAT`              | 在 Halo 官网个人中心创建个人令牌，只勾选「应用市场开发者 → 版本管理」。只存入仓库 Secret，勿提交到源码或填入主题设置。 |
| Variable | `HALO_APPSTORE_ENABLED` | 填入 `true` 启用。删除该变量或改为 `false` 即可关闭。                                                                  |

启用后，GitHub 附件上传成功才会运行 [Halo 官方发布 Action](https://github.com/halo-sigs/reusable-workflows/tree/v5.0.1/app-store-release-action)。它复用同一个 ZIP，读取包内的版本号和 Halo 兼容范围，并同步 Release 说明。**标为 Pre-release 的版本也会同步，并保留预发布标记。** PR、单独推送标签和 Release 草稿都不会触发同步。

若已启用但缺少应用 ID 或令牌，应用市场任务会报错，GitHub 上的安装包仍可下载。补齐配置后可重跑失败任务。若发布请求已发出，请先在应用管理页面确认该版本的状态，避免重复提交。

## 其他脚本

| 命令                    | 作用                                                            |
| ----------------------- | --------------------------------------------------------------- |
| `pnpm dev`              | 启动 Astro dev 和 Halo 模板物化                                 |
| `pnpm build`            | 生成生产模板到 `dist/templates/`                                |
| `pnpm run package`      | 重新构建并生成可上传的主题 ZIP                                  |
| `pnpm test:integration` | 在临时副本中离线安装锁定的依赖并测试 Astro 开发、故障恢复和打包 |
| `pnpm test:halo`        | 构建 ZIP，在临时 Docker 容器中安装主题并验证 Halo 渲染          |
| `pnpm check`            | 执行 Astro/TypeScript 诊断                                      |
| `pnpm test`             | 验证壁纸取色、明暗判断并运行 `@halo-sigs/astro-halo` 单元测试   |
| `pnpm lint`             | 使用 Oxlint 检查代码，发现警告或错误时返回非零状态              |
| `pnpm lint:fix`         | 自动修复 Oxlint 可安全修复的问题                                |
| `pnpm fmt`              | 使用 Oxfmt 格式化代码，也可沿用 `pnpm format`                   |
| `pnpm fmt:check`        | 检查格式，不修改文件                                            |

[Oxfmt](https://oxc.rs/docs/guide/usage/formatter/language-support) 负责格式化 Astro 和 TSX。Oxlint 检查 React 组件以及 Astro 的 frontmatter 和 `<script>`。[Oxlint 暂不检查模板标记](https://oxc.rs/compatibility)，请同时运行 `pnpm run check` 获取 Astro 和 TypeScript 诊断。Oxlint 和 Oxfmt 都跳过生成目录 `.astro/`、`dist/`、`templates/` 和 Halo 数据目录 `workplace/`。

VS Code 用户可安装工作区推荐的 Astro 和 Oxc 扩展。项目已将 Oxc 设为默认格式化工具。

`pnpm test:halo` 需要 Docker。它读取 Compose 的镜像版本，首次运行可能拉取镜像。测试使用无外网、无宿主端口、无工作区挂载的全新实例，验证页面渲染、布局、置顶去重、静态资源、语言回退、分页和 SEO。写入测试文章与自定义配置后，还会依次重载主题、用当前 ZIP 覆盖升级、切换主题、卸载和重装，结束后自动删除测试容器。浏览器覆盖范围、性能数据和升级验证边界见[发布前验收记录](release-qa.md)。

## 注意事项

- Astro 配置中 `base` 需与 `theme.yaml` 的 `metadata.name` 保持一致（当前为 `theme-liquid-glass`），这决定了静态资源的引用路径。
- Halo 静态资源必须位于 `templates/assets/`，所以源码图片、字体等 passthrough 资源应放在 `public/assets/`。`public/` 也可以存放**纯 Thymeleaf 模板**（例如 `public/fragments/post-list.html`），它们会原样复制到 `templates/` 对应路径，不经过 Astro 编译。
- 开发期会在 `templates/` 中写入 `.astro-halo-manifest.json`，用于精确管理生成文件和崩溃恢复。模板和公共文件共用一次发布记录，每个文件单独原子替换。磁盘中断后重启会重新同步未确认的文件。生产构建与该目录隔离。
- React Island 组件可通过 Halo 提供的 [API Client](https://www.npmjs.com/package/@halo-dev/api-client) 在客户端获取数据。
- `packages/astro-halo` 当前直接导出 TypeScript/Astro 源码且标记为 `private`，用于 workspace 验证。发布 npm 包前仍需补充独立构建和声明文件生成。
