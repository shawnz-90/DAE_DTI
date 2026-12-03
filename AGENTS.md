# 项目语言规则

- 应用面向用户的语言统一使用法语（fr-FR），包括导航、页面标题、按钮、表单标签、占位提示、校验信息、错误信息及通知。
- 页面 HTML 的 `lang` 使用 `fr`，组件库的本地化配置使用法语。
- 与用户的交流统一使用中文，包括说明、进度更新和交付总结。
- 代码标识符、路由、技术协议字段及海关规定的 JSON 字段不受界面语言规则影响，遵循对应技术规范。
- 后续新增或修改功能时持续遵守以上规则。

## 开发与部署

- 开发阶段使用本地 `npm run dev` 服务，利用热更新验证修改，不通过 Docker 反复构建。
- Docker 配置保留用于正式部署。用户未要求时，不为日常开发启动或重建容器。
- 本地 SQLite 文件位于 `data/app.sqlite`，Docker 的 SQLite 文件使用独立持久化卷。

## DAE 数据来源

- 新建 DAE 必须弹窗选择 ACHAT / VENTE，类型保存到 `dae_drafts.operation_type`。ACHAT：Expéditeur 和 Destinataire 取默认公司资料，Lieu de livraison 取默认仓库，Lieu d’expédition 取原订单。VENTE：Expéditeur 和 Lieu d’expédition 取默认设置，Destinataire 和 Lieu de livraison 取原订单。设置修改不追溯覆盖已有 DAE。
- `ConsignorTrader` 复制到 DAE 后允许用户修改，地点查询 API 不得覆盖这些字段。导出及预览使用 DAE 中保存的发货信息，数据映射不得替换这两个区块。
- 非出口 DAE 的 Lieu d’expédition 通过海关 API 查询更换；VENTE 的 Destinataire 和 Lieu de livraison 也复用 `lieux-expediteur` API，分别选择结果、分别回填，不互相覆盖。单结果自动应用，多结果由用户选择，最终编号使用 API 返回的 `numero`。`DestinationTypeCode = 6` 时开放相关资料的手动编辑，仍保留出口字段显隐规则。
- 修改 DAE 不得写回原始订单。
- API 搜索只在用户点击搜索或按回车时触发，页面加载和输入变化不自动请求。VENTE 发货地点默认搜索当前 DAE 的 `SENDER_EXCISE_NUMBER`，ACHAT 默认搜索原始发货地点号；收货人和收货地点默认搜索当前 DAE 的收货人号。搜索框可独立修改，不反向修改任何主体号码。
- API 错误必须展示实际 HTTP 状态、可用的返回信息和实际请求 URL，不得泄露 Cookie 等凭据。
- DAE 条件字段的显示规则存储在 SQLite 表 `dae_field_visibility_rules`，设置页 `/settings/fields` 可查看。编辑页、JSON 预览和导出使用同一套规则；隐藏字段不导出，但保留 DAE 中的值以便切换类型后恢复。进口字段还依赖 `OriginTypeCode`，不得仅按目的地判断。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
