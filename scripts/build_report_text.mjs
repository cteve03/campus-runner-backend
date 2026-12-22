#!/usr/bin/env node
/**
 * 把阅读版 Markdown 转成平台可直接粘贴的纯文本：
 * - 图片变成【此处插入图N：说明】占位符；
 * - 去掉标题、加粗、行内代码、链接等 Markdown 标记，保留表格与代码块内容；
 * - 统计字数，检查 200 字下限、2 万字上限和心得 100~500 字要求。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const source = path.join(ROOT, '提交材料', '实验报告-阅读版.md');
const output = path.join(ROOT, '提交材料', '实验报告-提交正文.txt');
const reflectionFile = path.join(ROOT, '提交材料', '结果分析与心得.txt');

const markdown = fs.readFileSync(source, 'utf8');

const imageMatches = [...markdown.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
const imageNames = [];
const missingImages = [];
for (const match of imageMatches) {
  const alt = match[1];
  const file = match[2];
  imageNames.push(alt);
  if (!fs.existsSync(path.join(path.dirname(source), file))) missingImages.push(file);
}
const figureNumbers = imageNames
  .map((alt) => {
    const numbered = alt.match(/^图\s*(\d+)\s/);
    return numbered ? Number(numbered[1]) : NaN;
  });
const expectedSequence = imageNames.every((alt, index) => {
  const numbered = alt.match(/^图\s*(\d+)\s/);
  return numbered && Number(numbered[1]) === index + 1;
});
console.log('图片引用：' + imageNames.length + ' 张；缺图：' + (missingImages.length ? missingImages.join('、') : '无'));
console.log('图片编号连续：' + (expectedSequence ? '是' : '否'));
if (missingImages.length || !expectedSequence) process.exitCode = 1;

function imagePlaceholder(line) {
  return line.replace(/!\[([^\]]*)\]\([^)]+\)/g, function (match, alt) {
    const numbered = alt.match(/^(图\s*\d+)\s*(.*)$/);
    if (numbered) {
      return '【此处插入' + numbered[1].replace(/\s+/g, '') + '：' + numbered[2] + '】';
    }
    return '【此处插入图片：' + alt + '】';
  });
}

const lines = markdown.replace(/\r\n/g, '\n').split('\n');
const result = [];
let inFence = false;

for (let line of lines) {
  if (/^```/.test(line.trim())) {
    inFence = !inFence;
    continue;
  }

  if (!inFence) {
    if (/^---+\s*$/.test(line.trim())) continue;
    line = imagePlaceholder(line);
    line = line.replace(/^#{1,6}\s+/, '');
    line = line.replace(/^>\s?/, '');
    line = line.replace(/\*\*([^*]+)\*\*/g, '$1');
    line = line.replace(/`([^`]+)`/g, '$1');
    line = line.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
  }

  result.push(line.replace(/[ \t]+$/g, ''));
}

const text = result.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
fs.writeFileSync(output, text, 'utf8');

const leftovers = [];
if (/^#{1,6}\s/m.test(text)) leftovers.push('标题标记');
if (/!\[[^\]]*\]\([^)]+\)/.test(text)) leftovers.push('Markdown 图片');
if (/```/.test(text)) leftovers.push('代码围栏');
if (/\*\*[^*]+\*\*/.test(text)) leftovers.push('加粗标记');

const codePoints = [...text].length;
const utf16 = text.length;
const placeholders = text.match(/【此处插入图\d+：/g) || [];

console.log('生成：' + path.relative(ROOT, output));
console.log('Unicode 字符数：' + codePoints);
console.log('UTF-16 长度：' + utf16);
console.log('图片占位符：' + placeholders.length + ' 个');
console.log('Markdown 残留：' + (leftovers.length ? leftovers.join('、') : '无'));

if (leftovers.length) process.exitCode = 1;
if (codePoints < 200) {
  console.error('正文不足 200 字！');
  process.exitCode = 1;
}
if (codePoints > 20000) {
  console.error('超过平台 20000 字上限！');
  process.exitCode = 1;
}

if (fs.existsSync(reflectionFile)) {
  const reflection = fs.readFileSync(reflectionFile, 'utf8').trim();
  const reflectionCount = [...reflection].length;
  console.log('结果分析与心得字符数：' + reflectionCount);
  if (reflectionCount < 100 || reflectionCount > 500) {
    console.error('结果分析与心得必须在 100~500 字之间！');
    process.exitCode = 1;
  }
} else {
  console.warn('未找到结果分析与心得文件：' + path.relative(ROOT, reflectionFile));
}
