# -*- coding: utf-8 -*-
"""生成实验五报告用的后端架构图、E-R 图与订单状态机图。"""
from pathlib import Path
import math
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "提交材料" / "images"
OUT.mkdir(parents=True, exist_ok=True)

FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"

BG = (255, 248, 242)
INK = (44, 33, 27)
MUTED = (155, 140, 129)
LINE = (243, 231, 221)
LINE_STRONG = (232, 218, 204)
BRAND = (255, 107, 53)
BRAND_DEEP = (233, 85, 36)
BRAND_SOFT = (255, 240, 231)
GREEN = (41, 155, 115)
GREEN_SOFT = (232, 247, 240)
BLUE = (53, 104, 232)
BLUE_SOFT = (234, 242, 255)
AMBER = (180, 106, 11)
AMBER_SOFT = (255, 243, 222)
RED = (201, 71, 58)
RED_SOFT = (255, 234, 231)
PURPLE = (119, 88, 217)
PURPLE_SOFT = (241, 235, 255)
WHITE = (255, 255, 255)
DARK = (39, 49, 63)
DARK_SOFT = (52, 64, 80)


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REGULAR, size)


def text(draw, xy, content, size=26, color=INK, bold=False, anchor="la"):
    draw.text(xy, content, font=font(size, bold), fill=color, anchor=anchor)


def fit_size(draw, content, max_size, max_width, bold=False, min_size=13):
    for size in range(int(max_size), int(min_size) - 1, -1):
        if draw.textlength(content, font=font(size, bold)) <= max_width:
            return size
    return int(min_size)


def fitted_text(draw, xy, content, max_size, max_width, color=INK, bold=False, anchor="ma", min_size=13):
    size = fit_size(draw, content, max_size, max_width, bold, min_size)
    text(draw, xy, content, size, color, bold, anchor)


def rounded(draw, box, radius, fill=WHITE, outline=LINE, width=2, shadow=True):
    x1, y1, x2, y2 = box
    if shadow:
        draw.rounded_rectangle((x1 + 6, y1 + 10, x2 + 6, y2 + 10), radius=radius, fill=(250, 240, 232))
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def pill(draw, xy, label, fill, color, size=22, pad_x=20, height=46, bold=True, outline=None):
    x, y = xy
    width = draw.textlength(label, font=font(size, bold)) + pad_x * 2
    draw.rounded_rectangle((x, y, x + width, y + height), radius=height // 2, fill=fill, outline=outline, width=2 if outline else 0)
    draw.text((x + width / 2, y + height / 2 - 1), label, font=font(size, bold), fill=color, anchor="mm")
    return x + width


def arrow_head(draw, tip, tail, color, size=20):
    angle = math.atan2(tip[1] - tail[1], tip[0] - tail[0])
    left = (tip[0] - size * math.cos(angle - math.pi / 6), tip[1] - size * math.sin(angle - math.pi / 6))
    right = (tip[0] - size * math.cos(angle + math.pi / 6), tip[1] - size * math.sin(angle + math.pi / 6))
    draw.polygon([tip, left, right], fill=color)


def arrow(draw, start, end, color=BRAND, width=5, dashed=False, head=True, both=False):
    if dashed:
        dx, dy = end[0] - start[0], end[1] - start[1]
        length = math.hypot(dx, dy)
        if length:
            ux, uy = dx / length, dy / length
            pos = 0
            while pos < length:
                a = (start[0] + ux * pos, start[1] + uy * pos)
                b = (start[0] + ux * min(pos + 14, length), start[1] + uy * min(pos + 14, length))
                draw.line([a, b], fill=color, width=width)
                pos += 26
    else:
        draw.line([start, end], fill=color, width=width)
    if head:
        arrow_head(draw, end, start, color, 18)
    if both:
        arrow_head(draw, start, end, color, 18)


def label_box(draw, xy, label, color=BRAND_DEEP, size=20, fill=BG, bold=True, max_width=None, pad_x=16):
    x, y = xy
    tw = draw.textlength(label, font=font(size, bold))
    if max_width:
        size = fit_size(draw, label, size, max_width, bold, 12)
        tw = draw.textlength(label, font=font(size, bold))
    box = (x - tw / 2 - pad_x, y - 21, x + tw / 2 + pad_x, y + 21)
    draw.rounded_rectangle(box, radius=18, fill=fill, outline=LINE, width=1)
    draw.text((x, y - 1), label, font=font(size, bold), fill=color, anchor="mm")


def background(title, subtitle, width, height):
    image = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, width, 10), fill=BRAND)
    draw.ellipse((width - 280, -170, width + 120, 230), fill=(255, 233, 215))
    draw.ellipse((-180, height - 280, 200, height + 80), fill=(255, 238, 222))
    text(draw, (88, 52), title, 42, INK, True)
    if subtitle:
        fitted_text(draw, (92, 112), subtitle, 22, width - 180, MUTED, False, "la", 15)
    return image, draw


# ---------------- 图 1 后端架构与请求链路 ----------------

def architecture_diagram():
    W, H = 1800, 1300
    image, draw = background(
        "橙风跑腿 · 实验五后端架构与请求链路",
        "Express 5 + better-sqlite3；接口按「接入 → 路由 → 业务 → 数据」分层，认证、状态机、事务与统一异常贯穿整条链路。",
        W, H
    )

    # 调用方
    text(draw, (92, 154), "调用方", 22, MUTED, True)
    clients = [
        ("微信小程序（实验四）", "wx.login → Bearer token", GREEN_SOFT, GREEN),
        ("H5 联调页 /web/", "同源 fetch /api，复用 domain.js", BRAND_SOFT, BRAND_DEEP),
        ("Postman / Node 测试", "JSON + multipart/curl", BLUE_SOFT, BLUE),
    ]
    cw, gap = 510, 30
    for i, (title, sub, fill, color) in enumerate(clients):
        x = 90 + i * (cw + gap)
        rounded(draw, (x, 185, x + cw, 270), 22, fill, color, 2)
        fitted_text(draw, (x + cw / 2, 202), title, 23, cw - 30, INK, True, "ma", 16)
        fitted_text(draw, (x + cw / 2, 235), sub, 17, cw - 30, MUTED, False, "ma", 12)
    arrow(draw, (900, 272), (900, 310), BRAND, 4)
    label_box(draw, (900, 292), "HTTPS · JSON / multipart", BRAND_DEEP, 17)

    # 分层结构
    layers = [
        {
            "key": "01", "title": "接入层 middleware", "y": 322, "h": 120,
            "sub": "安全头、跨域、全局限流、JSON 大小限制、请求编号、统一异常出口",
            "items": [
                ("helmet", "CSP / nosniff"), ("CORS", "来源白名单"), ("限流", "全局 / 登录 / 上传"),
                ("JSON", "256KB 上限"), ("requestId", "日志追踪"), ("统一异常", "不泄露堆栈")
            ],
            "tone": BLUE
        },
        {
            "key": "02", "title": "路由层 routes", "y": 477, "h": 155,
            "sub": "只做 HTTP 契约：路径、方法、状态码、参数读取与响应封装",
            "items": [
                ("GET /health", "服务与数据库状态"), ("POST /auth/login", "登录 · JWT 发放"), ("GET /orders", "列表 / 发布 / 详情"),
                ("POST /orders/:id/*", "accept / complete / cancel / review"), ("POST /uploads", "multipart + 魔数校验"), ("GET /admin/stats", "仅 ADMIN")
            ],
            "tone": BRAND
        },
        {
            "key": "03", "title": "业务层 services", "y": 667, "h": 190,
            "sub": "状态机、权限与参与方校验、事务边界；业务异常统一抛 AppError",
            "items": [
                ("auth.service", "JWT 认证 · 角色以数据库为准\n允许的 USER/RUNNER 切换"),
                ("order.service", "发布 / 查询 / 接单 / 完成 / 取消 / 评价\n事务 T1：接单 = 更新订单 + 写记录 + 通知"),
                ("upload.service", "魔数识别 · 安全文件名 · 归属记录"),
                ("notification.service", "站内消息列表 · 全部已读"),
                ("admin.service", "运营统计 · 角色边界")
            ],
            "tone": GREEN
        },
        {
            "key": "04", "title": "数据层 models 与 SQLite", "y": 892, "h": 170,
            "sub": "参数化 SQL；外键、CHECK、UNIQUE 约束；金额以分保存；时间统一 ISO 8601",
            "items": [
                ("users", "账号 · 角色"), ("orders", "订单主表"), ("take_records", "一对一接单记录"),
                ("reviews", "完成后的评价"), ("notifications", "站内通知"), ("uploads", "上传文件归属")
            ],
            "tone": PURPLE
        }
    ]

    for layer in layers:
        y = layer["y"]
        h = layer["h"]
        rounded(draw, (90, y, 1710, y + h), 26, WHITE, LINE, 2)
        # 编号
        draw.ellipse((112, y + 16, 150, y + 54), fill=layer["tone"])
        text(draw, (131, y + 35), layer["key"], 17, WHITE, True, anchor="mm")
        text(draw, (166, y + 16), layer["title"], 26, INK, True)
        fitted_text(draw, (166, y + 48), layer["sub"], 17, 1520, MUTED, False, "la", 12)
        items = layer["items"]
        available = 1500
        gap_item = 12
        width = (available - gap_item * (len(items) - 1)) / len(items)
        display_y = y + 74
        multiline = any("\n" in item[1] for item in items)
        item_h = h - 90 if multiline else 56
        for i, (title, sub) in enumerate(items):
            x = 112 + i * (width + gap_item)
            box = (x, display_y, x + width, display_y + item_h)
            is_key = ("事务" in sub) or ("仅 ADMIN" in sub) or ("以数据库为准" in sub)
            fill = BRAND_SOFT if is_key else (255, 252, 249)
            outline = BRAND if is_key else LINE
            draw.rounded_rectangle(box, radius=14, fill=fill, outline=outline, width=2)
            if "\n" in sub:
                title_part, sub_part = sub.split("\n", 1)
                fitted_text(draw, (x + width / 2, display_y + 11), title, 18, width - 18, INK, True, "ma", 12)
                fitted_text(draw, (x + width / 2, display_y + 35), title_part, 15, width - 16, MUTED, False, "ma", 10)
                fitted_text(draw, (x + width / 2, display_y + 55), sub_part, 14, width - 16, BRAND_DEEP, True, "ma", 10)
            else:
                fitted_text(draw, (x + width / 2, display_y + 6), title, 18, width - 16, INK, True, "ma", 11)
                fitted_text(draw, (x + width / 2, display_y + 30), sub, 14, width - 16, MUTED, False, "ma", 10)

        if layer["key"] != "04":
            arrow(draw, (900, y + h), (900, y + h + 30), BRAND, 4)

    # 持久化与静态资源
    rounded(draw, (90, 1090, 1710, 1190), 24, (255, 251, 247), LINE_STRONG, 2)
    text(draw, (116, 1108), "持久化与静态资源", 23, INK, True)
    chips = [
        ("SQLite data/runner.db", "WAL · busy_timeout · 外键开启", PURPLE_SOFT, PURPLE),
        ("data/uploads/", "仅随机文件名 · 5MB · 魔数校验", BRAND_SOFT, BRAND_DEEP),
        ("seed/media/", "演示图片 · /media 只读", AMBER_SOFT, AMBER),
        ("web/ + /shared/domain.js", "实验四 H5 联调页与共享契约", GREEN_SOFT, GREEN),
    ]
    cx = 116
    for title, sub, fill, color in chips:
        width = 370
        draw.rounded_rectangle((cx, 1142, cx + width, 1178), radius=12, fill=fill, outline=LINE, width=1)
        fitted_text(draw, (cx + width / 2, 1149), title, 14, width - 16, color, True, "ma", 10)
        fitted_text(draw, (cx + width / 2, 1164), sub, 11, width - 16, MUTED, False, "ma", 9)
        cx += width + 14

    # 底部说明
    draw.rounded_rectangle((90, 1210, 1710, 1272), radius=18, fill=WHITE, outline=LINE, width=2)
    fitted_text(
        draw,
        (114, 1221),
        "链路：请求 → 接入层 → 路由 → 业务 → 模型 → SQLite；响应统一 { code, message, data }。"
        "JWT 只携带 sub（用户 ID），角色每次从数据库读取；接单事务同时写 orders / take_records / notifications，失败整体回滚。",
        18, 1560, (126, 92, 66), False, "la", 12
    )
    image.save(OUT / "图1-后端架构与请求链路.png", quality=95)


# ---------------- 图 2 E-R 图 ----------------

def entity_box(draw, x, y, w, title, cn, fields, header_color, header_soft, row_h=21, title_size=24):
    h = 64 + len(fields) * row_h + 18
    rounded(draw, (x, y, x + w, y + h), 20, WHITE, LINE, 2)
    # 顶部色条
    draw.rounded_rectangle((x, y, x + w, y + 58), radius=20, fill=header_soft, outline=header_color, width=2)
    draw.rectangle((x + 2, y + 38, x + w - 2, y + 58), fill=header_soft)
    draw.line((x, y + 58, x + w, y + 58), fill=header_color, width=2)
    text(draw, (x + 18, y + 11), title, title_size, header_color, True)
    fitted_text(draw, (x + w - 18, y + 20), cn, 16, w - 150, MUTED, False, "ra", 11)
    for i, field in enumerate(fields):
        name, tag = field
        fy = y + 72 + i * row_h
        text(draw, (x + 18, fy), name, 16, INK, False)
        if tag:
            tag_color = {"PK": BRAND_DEEP, "FK": GREEN, "UK": BLUE}.get(tag, MUTED)
            tag_fill = {"PK": BRAND_SOFT, "FK": GREEN_SOFT, "UK": BLUE_SOFT}.get(tag, (248, 243, 238))
            tw = draw.textlength(tag, font=font(12, True)) + 14
            draw.rounded_rectangle((x + w - 18 - tw, fy + 1, x + w - 18, fy + 20), radius=8, fill=tag_fill, outline=tag_color, width=1)
            draw.text((x + w - 18 - tw / 2, fy + 9), tag, font=font(12, True), fill=tag_color, anchor="mm")
        else:
            dot_color = (200, 185, 173)
            draw.ellipse((x + w - 32, fy + 8, x + w - 26, fy + 14), fill=dot_color)
    return (x, y, w, h)


def relation_label(draw, xy, label, color=BRAND_DEEP):
    label_box(draw, xy, label, color, 16, fill=BG, pad_x=10)


def er_diagram():
    W, H = 1900, 1320
    image, draw = background(
        "橙风跑腿 · 实验五 E-R 图",
        "核心实体：用户、订单、接单记录、评价、通知、上传文件；订单图片独立成表。金额按分存储，时间统一为 ISO 8601 字符串。",
        W, H
    )

    x = 92
    x = pill(draw, (x, 160), "PK 主键", BRAND_SOFT, BRAND_DEEP, size=18, height=38)
    x += 12
    x = pill(draw, (x, 160), "FK 外键", GREEN_SOFT, GREEN, size=18, height=38)
    x += 12
    x = pill(draw, (x, 160), "UK 唯一约束", BLUE_SOFT, BLUE, size=18, height=38)
    x += 12
    pill(draw, (x, 160), "1 : N / 1 : 1 关系", AMBER_SOFT, AMBER, size=18, height=38)

    users = entity_box(draw, 100, 235, 400, "users", "用户", [
        ("id", "PK"), ("openid", "UK"), ("nickname", ""), ("student_no", ""),
        ("college", ""), ("role", ""), ("created_at", "")
    ], PURPLE, PURPLE_SOFT)

    orders = entity_box(draw, 690, 205, 480, "orders", "订单", [
        ("id", "PK"), ("order_no", "UK"), ("type", ""), ("title", ""), ("pickup", ""),
        ("destination", ""), ("reward_cents", ""), ("status", ""), ("publisher_id", "FK"),
        ("runner_id", "FK"), ("contact", ""), ("created_at", ""), ("accepted_at", ""),
        ("completed_at", ""), ("cancelled_at", "")
    ], BRAND, BRAND_SOFT)

    order_images = entity_box(draw, 1320, 160, 420, "order_images", "订单图片", [
        ("order_id", "FK"), ("position", ""), ("path", "")
    ], BRAND, BRAND_SOFT)
    take_records = entity_box(draw, 1320, 470, 420, "take_records", "接单记录", [
        ("id", "PK"), ("order_id", "FK"), ("taker_id", "FK"), ("taken_at", ""), ("finished_at", "")
    ], GREEN, GREEN_SOFT)
    reviews = entity_box(draw, 1320, 750, 420, "reviews", "评价", [
        ("id", "PK"), ("order_id", "FK"), ("reviewer_id", "FK"), ("score", ""),
        ("comment", ""), ("created_at", "")
    ], BLUE, BLUE_SOFT)
    notifications = entity_box(draw, 690, 750, 480, "notifications", "站内通知", [
        ("id", "PK"), ("user_id", "FK"), ("order_id", "FK"), ("type", ""),
        ("text", ""), ("is_read", ""), ("created_at", "")
    ], AMBER, AMBER_SOFT)
    uploads = entity_box(draw, 100, 750, 400, "uploads", "上传文件", [
        ("id", "PK"), ("owner_id", "FK"), ("path", "UK"), ("original_name", ""),
        ("content_type", ""), ("size_bytes", ""), ("created_at", "")
    ], PURPLE, PURPLE_SOFT)

    # 核心关系连线
    arrow(draw, (500, 352), (690, 352), BRAND, 4)
    relation_label(draw, (594, 322), "publisher_id  1:N")
    arrow(draw, (500, 452), (690, 452), BRAND, 4)
    relation_label(draw, (590, 482), "runner_id  1:N（可空）")

    arrow(draw, (1170, 300), (1320, 300), BRAND, 4)
    relation_label(draw, (1245, 270), "1:N")

    arrow(draw, (1170, 520), (1320, 560), GREEN, 4)
    relation_label(draw, (1242, 518), "1:1")

    draw.line([(1170, 600), (1270, 600)], fill=BLUE, width=4)
    draw.line([(1270, 600), (1270, 880)], fill=BLUE, width=4)
    arrow(draw, (1270, 880), (1320, 880), BLUE, 4)
    relation_label(draw, (1230, 630), "1:N")

    arrow(draw, (940, 636), (940, 750), AMBER, 4)
    relation_label(draw, (940, 690), "1:N")

    arrow(draw, (300, 560), (300, 750), PURPLE, 4)
    relation_label(draw, (300, 650), "owner_id 1:N")

    # 弱关联（图片路径）
    draw.line([(1120, 1030), (1120, 1080)], fill=MUTED, width=3)

    # 关系摘要
    draw.rounded_rectangle((90, 1072, 1810, 1200), radius=22, fill=WHITE, outline=LINE, width=2)
    text(draw, (116, 1090), "关系摘要与约束", 23, INK, True)
    fitted_text(
        draw, (116, 1124),
        "users 1—N orders（publisher_id 发布；runner_id 接单，可空，且不能等于发布者）；orders 1—N order_images（position 0~2）；"
        "orders 1—1 take_records（order_id 唯一）；orders 1—N reviews；orders 1—N notifications；",
        17, 1660, (126, 92, 66), False, "la", 12
    )
    fitted_text(
        draw, (116, 1154),
        "users 1—N take_records（taker_id）、reviews（reviewer_id）、notifications（user_id）、uploads（owner_id）；"
        "order_images.path 引用 uploads.path（应用层弱关联）；reviews 唯一约束 (order_id, reviewer_id)。",
        17, 1660, (126, 92, 66), False, "la", 12
    )

    # 底部说明
    fitted_text(
        draw, (92, 1220),
        "订单状态由 CHECK 约束兜底：PENDING 无 runner；ONGOING/COMPLETED 有 runner 与 accepted_at；COMPLETED 有 completed_at；CANCELLED 仅有 cancelled_at。",
        18, 1700, MUTED, False, "la", 13
    )
    fitted_text(
        draw, (92, 1254),
        "外键策略：用户被订单、接单记录、评价、通知与上传记录引用，删除受限；订单删除时级联清理图片、接单记录、评价与通知（业务接口不提供删除）。",
        18, 1700, MUTED, False, "la", 13
    )
    image.save(OUT / "图2-E-R图.png", quality=95)


# ---------------- 图 3 订单状态机与权限 ----------------

def state_machine_diagram():
    W, H = 1800, 1210
    image, draw = background(
        "橙风跑腿 · 订单状态机与权限边界",
        "状态只按 PENDING → ONGOING → COMPLETED / CANCELLED 流转；每次变更都校验角色、参与关系与前置状态，非法跃迁返回 409。",
        W, H
    )

    x = 92
    x = pill(draw, (x, 160), "USER 普通用户", BLUE_SOFT, BLUE, size=18, height=38)
    x += 12
    x = pill(draw, (x, 160), "RUNNER 跑腿员", GREEN_SOFT, GREEN, size=18, height=38)
    x += 12
    x = pill(draw, (x, 160), "ADMIN 管理员", PURPLE_SOFT, PURPLE, size=18, height=38)
    x += 12
    pill(draw, (x, 160), "状态变更统一写在事务中", BRAND_SOFT, BRAND_DEEP, size=18, height=38)

    states = {
        "PENDING": (150, 310, 320, 130, "待接单", "等待跑腿员接单", AMBER_SOFT, AMBER),
        "ONGOING": (720, 310, 320, 130, "进行中", "跑腿员正在处理", BLUE_SOFT, BLUE),
        "COMPLETED": (1290, 310, 320, 130, "已完成", "发布者可评价", GREEN_SOFT, GREEN),
        "CANCELLED": (720, 600, 320, 130, "已取消", "终态，仅查看", (242, 239, 236), (125, 113, 103))
    }
    for code, (x, y, w, h, cn, hint, fill, color) in states.items():
        draw.rounded_rectangle((x + 6, y + 10, x + w + 6, y + h + 10), radius=26, fill=(250, 240, 232))
        draw.rounded_rectangle((x, y, x + w, y + h), radius=26, fill=fill, outline=color, width=2)
        text(draw, (x + w / 2, y + 20), code, 18, color, True, anchor="ma")
        text(draw, (x + w / 2, y + 46), cn, 31, INK, True, anchor="ma")
        text(draw, (x + w / 2, y + 93), hint, 17, MUTED, anchor="ma")

    # 接单
    arrow(draw, (470, 375), (720, 375), BRAND, 6)
    label_box(draw, (595, 337), "accept 接单", BRAND_DEEP, 19)
    fitted_text(draw, (595, 410), "RUNNER 且非发布者", 16, 190, MUTED, False, "ma", 11)
    fitted_text(draw, (595, 437), "UPDATE WHERE status='PENDING'", 14, 230, MUTED, False, "ma", 10)

    # 完成
    arrow(draw, (1040, 375), (1290, 375), BRAND, 6)
    label_box(draw, (1165, 337), "complete 完成", BRAND_DEEP, 19)
    fitted_text(draw, (1165, 410), "仅该订单接单跑腿员", 16, 200, MUTED, False, "ma", 11)
    fitted_text(draw, (1165, 437), "UPDATE WHERE status='ONGOING'", 14, 240, MUTED, False, "ma", 10)

    # 取消
    draw.line([(310, 440), (310, 665), (680, 665)], fill=RED, width=5, joint="curve")
    arrow(draw, (680, 665), (720, 665), RED, 5)
    label_box(draw, (520, 665), "cancel 取消 · 仅发布者 · 仅 PENDING", RED, 16)

    # 评价注释
    draw.line([(1450, 440), (1450, 550)], fill=GREEN, width=3)
    draw.rounded_rectangle((1180, 550, 1700, 690), radius=18, fill=WHITE, outline=GREEN, width=2)
    text(draw, (1206, 568), "review 评价（不改状态）", 21, GREEN, True)
    fitted_text(draw, (1206, 602), "仅 COMPLETED 订单的发布者可评价一次；", 17, 460, INK, False, "la", 12)
    fitted_text(draw, (1206, 630), "reviews 追加记录，唯一约束 (order_id, reviewer_id)，", 17, 460, INK, False, "la", 12)
    fitted_text(draw, (1206, 658), "评价后向接单跑腿员写入 ORDER_REVIEWED 通知。", 17, 460, INK, False, "la", 12)

    # 事务卡片
    cards = [
        (110, 735, 780, 120, "接单事务 T1：accept", GREEN, GREEN_SOFT, [
            "1. 校验：用户是 RUNNER、非发布者、订单为 PENDING",
            "2. UPDATE orders SET status='ONGOING', runner_id, accepted_at",
            "3. INSERT take_records（order_id UNIQUE） + INSERT ORDER_ACCEPTED 通知",
            "4. 任意一步失败 → 整体回滚，订单仍为 PENDING、无接单记录"
        ]),
        (920, 735, 780, 120, "完成事务 T2：complete", BLUE, BLUE_SOFT, [
            "1. 校验：接单跑腿员本人、订单为 ONGOING",
            "2. 更新 orders（status='COMPLETED', completed_at）",
            "3. 回填 take_records.finished_at + INSERT ORDER_COMPLETED 通知",
            "4. 订单、记录、通知保持同一事务"
        ])
    ]
    for x, y, w, h, title, color, fill, lines in cards:
        draw.rounded_rectangle((x, y, x + w, y + h), radius=20, fill=fill, outline=color, width=2)
        text(draw, (x + 20, y + 12), title, 21, color, True)
        for i, line in enumerate(lines):
            fitted_text(draw, (x + 20, y + 45 + i * 19), line, 15, w - 40, INK if i == 0 else MUTED, False, "la", 11)

    # 权限矩阵
    draw.rounded_rectangle((90, 890, 1710, 1040), radius=22, fill=WHITE, outline=LINE, width=2)
    text(draw, (116, 908), "接口权限矩阵（认证解决“你是谁”，鉴权解决“你能做什么”）", 23, INK, True)
    matrix = [
        ("发布订单", "USER / RUNNER", "ADMIN 不允许；字段校验", BRAND_SOFT, BRAND_DEEP),
        ("接单 accept", "RUNNER 且非发布者", "普通用户 403；自己的单 403", GREEN_SOFT, GREEN),
        ("完成 complete", "仅接单跑腿员", "其他跑腿员 403；非进行中 409", BLUE_SOFT, BLUE),
        ("取消 cancel", "仅发布者且 PENDING", "进行中 / 已完成 409", AMBER_SOFT, AMBER),
        ("评价 review", "发布者 · COMPLETED · 一次", "跑腿员 / 非参与方 403", PURPLE_SOFT, PURPLE)
    ]
    cw, gap = 300, 12
    for i, (title, role, desc, fill, color) in enumerate(matrix):
        x = 112 + i * (cw + gap)
        draw.rounded_rectangle((x, 948, x + cw, 1022), radius=14, fill=fill, outline=color, width=1)
        text(draw, (x + 14, 958), title, 18, color, True)
        fitted_text(draw, (x + 14, 982), role, 14, cw - 28, INK, True, "la", 10)
        fitted_text(draw, (x + 14, 1003), desc, 13, cw - 28, MUTED, False, "la", 9)

    # 错误码与备注
    draw.rounded_rectangle((90, 1070, 1710, 1140), radius=18, fill=WHITE, outline=LINE, width=2)
    fitted_text(
        draw, (114, 1084),
        "非法状态跃迁：409 ORDER_STATE_CONFLICT（对应前端契约）；角色不符 / 非参与方：403；参数非法：400；未登录：401；订单不存在：404。",
        18, 1560, (126, 92, 66), False, "la", 12
    )
    fitted_text(
        draw, (114, 1112),
        "数据层 CHECK 约束再次兜底：PENDING 必须无 runner；ONGOING/COMPLETED 必须有 accepted_at 与 runner；COMPLETED 必须有 completed_at；CANCELLED 只有 cancelled_at。",
        16, 1560, MUTED, False, "la", 11
    )

    image.save(OUT / "图3-订单状态机与权限.png", quality=95)


if __name__ == "__main__":
    architecture_diagram()
    er_diagram()
    state_machine_diagram()
    print("diagrams ->", OUT)
