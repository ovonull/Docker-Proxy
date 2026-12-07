/**
 * 站点公开信息路由
 * 提供前端页脚所需的 GitHub 地址、年份、落地页开关。
 * GitHub 地址可在后台覆盖；未设置时回退到初始化时锁定的地址。
 */
const express = require('express');
const router = express.Router();
const logger = require('../logger');
const configServiceDB = require('../services/configServiceDB');
const { requireLogin } = require('../middleware/auth');

const DEFAULT_GITHUB_URL = 'https://github.com/ovonull/Docker-Proxy';

// 前台落地页（/）是否展示。默认开启；后端存储键 configs.landingVisible。
const LANDING_VISIBLE_KEY = 'landingVisible';
const DEFAULT_LANDING_VISIBLE = true;

// 后台可配置值。未配置时回退到初始化锁定的地址。
const GITHUB_URL_KEY = 'githubUrl';

async function readGithubUrl() {
  const configured = await configServiceDB.getConfig(GITHUB_URL_KEY);
  if (typeof configured === 'string' && configured.trim()) return configured.trim();
  return (await configServiceDB.getLockedGithubUrl()) || DEFAULT_GITHUB_URL;
}

// 公开接口：站点信息
router.get('/', async (req, res) => {
  try {
    res.json({
      githubUrl: await readGithubUrl(),
      year: new Date().getFullYear(),
      siteName: 'Docker 镜像加速服务'
    });
  } catch (error) {
    res.json({
      githubUrl: DEFAULT_GITHUB_URL,
      year: new Date().getFullYear(),
      siteName: 'Docker 镜像加速服务'
    });
  }
});

// 管理接口：读取仓库地址
router.get('/github-url', requireLogin, async (req, res) => {
  try {
    res.json({ githubUrl: await readGithubUrl() });
  } catch (error) {
    logger.error('读取 GitHub 地址失败:', error);
    res.status(500).json({ error: '读取失败', details: error.message });
  }
});

// 管理接口：更新仓库地址
router.put('/github-url', requireLogin, async (req, res) => {
  try {
    const { githubUrl } = req.body || {};
    const value = String(githubUrl == null ? '' : githubUrl).trim();
    if (!value) {
      return res.status(400).json({ error: 'GitHub 地址不能为空' });
    }
    let parsed;
    try {
      parsed = new URL(value);
    } catch (_) {
      return res.status(400).json({ error: 'GitHub 地址格式不正确' });
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
      return res.status(400).json({ error: 'GitHub 地址只支持 http/https' });
    }
    await configServiceDB.saveConfig(GITHUB_URL_KEY, value, '页脚 GitHub 仓库地址');
    logger.info(`站点 GitHub 地址已更新: ${value}`);
    res.json({ success: true, githubUrl: value });
  } catch (error) {
    logger.error('保存 GitHub 地址失败:', error);
    res.status(500).json({ error: '保存失败', details: error.message });
  }
});

// 公开接口：前台落地页（/）是否展示（无需登录）。
//  状态保存在 configs 表（key=landingVisible），默认开启；查询异常时按"开启"返回，避免误关。
router.get('/landing-visible', async (req, res) => {
  try {
    const stored = await configServiceDB.getConfig(LANDING_VISIBLE_KEY);
    // 未显式配置视为默认开启；同时把非布尔值规整成布尔值。
    const visible = stored === undefined || stored === null
      ? DEFAULT_LANDING_VISIBLE
      : !!stored;
    res.json({ visible });
  } catch (error) {
    logger.warn('读取 landingVisible 失败，按默认开启返回:', error.message);
    res.json({ visible: DEFAULT_LANDING_VISIBLE });
  }
});

// 后台接口：切换前台落地页（/）的展示开关（需登录）。
router.post('/landing-visible', requireLogin, async (req, res) => {
  try {
    const { visible } = req.body || {};
    if (typeof visible !== 'boolean') {
      return res.status(400).json({ error: 'visible 必须是布尔值' });
    }
    await configServiceDB.saveConfig(
      LANDING_VISIBLE_KEY,
      visible,
      '前台落地页（/）是否对访客展示'
    );
    logger.info(`前台落地页展示开关已更新为: ${visible}`);
    res.json({ success: true, visible });
  } catch (error) {
    logger.error('保存 landingVisible 失败:', error);
    res.status(500).json({ error: '保存失败', details: error.message });
  }
});

module.exports = router;
