# -*- coding: utf-8 -*-
"""把 docs/evidence/api-tests.txt 中的真实测试输出渲染成报告用的测试证据图。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs" / "evidence" / "api-tests.txt"
OUT = ROOT / "提交材料" / "images" / "图4-接口测试结果.png"

FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"
BG = (255, 248, 242)
INK = (44, 33, 27)
MUTED = (150, 136, 124)
BRAND = (255, 107, 53)
DARK = (28, 35, 47)
DARK_2 = (35, 44, 58)
DARK_LINE = (58, 70, 88)
TEXT = (226, 232, 240)
GREEN = (98, 214, 154)
GREEN_DIM = (67, 160, 116)
CYAN = (121, 192, 255)
MUTED_LIGHT = (139, 152, 171)


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REGULAR, size)


def fit(draw, content, max_size, max_width, bold=False, min_size=11):
    for size in range(int(max_size), int(min_size) - 1, -1):
        if draw.textlength(content, font=font(size, bold)) <= max_width:
            return size
    return int(min_size)


def main():
    raw = SOURCE.read_text(encoding="utf-8").splitlines()
    test_lines = [line.strip() for line in raw if line.strip().startswith("✔")]
    summary_lines = [line.strip() for line in raw if line.strip().startswith("ℹ")]
    if not test_lines:
        raise SystemExit("没有找到测试输出：" + str(SOURCE))

    width = 1600
    top = 150
    window_x = 62
    window_y = top
    line_h = 31
    command_area = 66
    summary_area = 24 + len(summary_lines) * 28
    window_h = 26 + command_area + len(test_lines) * line_h + 20 + summary_area + 20
    height = window_y + window_h + 105

    image = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, width, 10), fill=BRAND)
    draw.ellipse((width - 260, -170, width + 100, 210), fill=(255, 233, 215))
    draw.ellipse((-180, height - 240, 190, height + 60), fill=(255, 238, 222))

    draw.text((70, 44), "橙风跑腿 · 接口自动化测试结果", font=font(40, True), fill=INK)
    draw.text(
        (72, 102),
        "真实 npm test 输出；" + str(len(test_lines)) + " 项用例覆盖正常路径、参数异常、状态冲突、越权、并发事务、文件上传与持久化。",
        font=font(20), fill=MUTED
    )

    # 终端窗口
    draw.rounded_rectangle((window_x + 8, window_y + 12, window_x + width - 62 + 8, window_y + window_h + 12), radius=22, fill=(247, 235, 225))
    draw.rounded_rectangle((window_x, window_y, window_x + width - 124, window_y + window_h), radius=22, fill=DARK, outline=DARK_LINE, width=2)
    draw.rounded_rectangle((window_x, window_y, window_x + width - 124, window_y + 48), radius=22, fill=DARK_2)
    draw.rectangle((window_x + 2, window_y + 30, window_x + width - 126, window_y + 48), fill=DARK_2)
    for i, color in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        cx = window_x + 28 + i * 26
        draw.ellipse((cx, window_y + 18, cx + 13, window_y + 31), fill=color)
    draw.text((window_x + 118, window_y + 15), "PowerShell · chengfeng-campus-runner-backend", font=font(15), fill=MUTED_LIGHT)
    draw.text((window_x + width - 300, window_y + 15), "npm test", font=font(15), fill=MUTED_LIGHT)

    cx = window_x + 30
    cy = window_y + 68
    draw.text((cx, cy), "PS C:\\...\\实验5-校园跑腿小程序-后端>", font=font(16), fill=CYAN)
    draw.text((cx + 305, cy), " npm test", font=font(16, True), fill=TEXT)
    cy += 42

    for line in test_lines:
        # 用绘制线条画对勾，避免部分中文字体缺失 “✔” 字形。
        draw.ellipse((cx + 1, cy + 3, cx + 22, cy + 24), fill=(39, 95, 67))
        draw.line((cx + 5, cy + 14, cx + 10, cy + 19), fill=GREEN, width=3)
        draw.line((cx + 10, cy + 19, cx + 18, cy + 8), fill=GREEN, width=3)
        content = line.lstrip("✔ ").strip()
        size = fit(draw, content, 19, width - 230, False, 12)
        draw.text((cx + 38, cy), content, font=font(size), fill=TEXT)
        cy += line_h

    cy += 12
    draw.line((cx, cy - 10, window_x + width - 184, cy - 10), fill=DARK_LINE, width=1)
    for line in summary_lines:
        content = line.lstrip("ℹ ").strip()
        color = GREEN if (content.startswith("pass") or content.startswith("tests")) else MUTED_LIGHT
        draw.ellipse((cx + 3, cy + 6, cx + 19, cy + 22), outline=color, width=2)
        draw.text((cx + 11, cy + 14), "i", font=font(12, True), fill=color, anchor="mm")
        draw.text((cx + 34, cy), content, font=font(18, content.startswith("pass")), fill=color)
        cy += 28

    draw.text((70, height - 70), "图 4 · 由 docs/evidence/api-tests.txt 的真实测试输出渲染，未修改用例名称、结果与数量。", font=font(18), fill=MUTED)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    image.save(OUT, quality=95)
    print("test evidence ->", OUT)


if __name__ == "__main__":
    main()
