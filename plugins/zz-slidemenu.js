'use strict';
/**
 * JAYDEN XMD — Modern Sliding Menu (carousel)
 * .menu            → list menu: Open Menu button -> categories
 * .menu <category> → full command list of that category
 * .menu <command>  → info about a single command
 *
 * File name starts with "zz-" so it loads LAST and overrides the older
 * text-only `menu` commands from other plugin bundles.
 */
const settings = require('../settings');

let baileys;
try { baileys = require('@whiskeysockets/baileys'); } catch { baileys = {}; }
const { generateWAMessageContent, generateWAMessageFromContent } = baileys;

const MENU_IMAGE = process.env.MENU_IMAGE || 'https://files.catbox.moe/f48o1t.jpg';

// Merge the many raw plugin categories into a clean set of cards.
const GROUPS = [
  { id: 'ai',       emoji: '🤖', name: 'AI & Chat',       match: ['ai', 'chatbot'] },
  { id: 'download', emoji: '📥', name: 'Downloader',      match: ['download', 'downloader', 'apks', 'upload'] },
  { id: 'music',    emoji: '🎵', name: 'Music & Media',   match: ['music', 'media'] },
  { id: 'fun',      emoji: '🎯', name: 'Fun & Quotes',    match: ['fun', 'quotes', 'random'] },
  { id: 'games',    emoji: '🎮', name: 'Games',           match: ['games', 'game'] },
  { id: 'group',    emoji: '👥', name: 'Group & Admin',   match: ['group', 'admin'] },
  { id: 'image',    emoji: '🖼️', name: 'Image & Sticker', match: ['images', 'stickers', 'sticker', 'maker'] },
  { id: 'search',   emoji: '🔍', name: 'Search & Stalk',  match: ['search', 'stalk', 'stalker', 'news'] },
  { id: 'tools',    emoji: '🧰', name: 'Tools & Utility', match: ['tools', 'utility'] },
  { id: 'owner',    emoji: '👑', name: 'Owner',           match: ['owner'] },
  { id: 'info',     emoji: '🏠', name: 'Main & Info',     match: ['info', 'main', 'general', 'menu', 'misc', 'nsfw'] },
];

const small = s => String(s);

function uptime() {
  const t = process.uptime();
  return `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m ${Math.floor(t % 60)}s`;
}

/** Unique commands from the live registry (aliases map to the same object). */
function collect() {
  const reg = global.botCommands;
  const seen = new Set();
  const out = [];
  if (!reg) return out;
  for (const c of reg.values()) {
    if (!c || seen.has(c) || !c.pattern) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

function grouped(cmds) {
  const map = new Map(GROUPS.map(g => [g.id, { ...g, cmds: [] }]));
  const other = { id: 'other', emoji: '🧩', name: 'Other', match: [], cmds: [] };
  for (const c of cmds) {
    const cat = String(c.category || 'other').toLowerCase();
    const g = GROUPS.find(x => x.match.includes(cat));
    (g ? map.get(g.id) : other).cmds.push(c);
  }
  const list = [...map.values()];
  if (other.cmds.length) list.push(other);
  return list.filter(g => g.cmds.length).sort((a, b) => b.cmds.length - a.cmds.length);
}

const names = g => g.cmds.map(c => c.pattern).sort();

async function imageHeader(sock) {
  const content = await generateWAMessageContent(
    { image: { url: MENU_IMAGE } },
    { upload: sock.waUploadToServer }
  );
  return content.imageMessage;
}

function cardBody(g, prefix, max = 14) {
  const all = names(g);
  const shown = all.slice(0, max).map(n => `▸ ${prefix}${n}`).join('\n');
  const more = all.length > max ? `\n… +${all.length - max} zaidi` : '';
  return `${shown}${more}`;
}

async function sendCarousel(sock, chatId, message, groups, prefix, total) {
  // List-style menu: one "Open menu" button -> list of categories
  const img = await imageHeader(sock);
  const rows = groups.map(g => ({
    header: g.emoji,
    title: g.name,
    description: `${g.cmds.length} commands`,
    id: `${prefix}menu ${g.id}`,
  }));
  rows.push({ header: '📜', title: 'All Commands', description: `${total} commands`, id: `${prefix}menu all` });

  const msg = generateWAMessageFromContent(chatId, {
    viewOnceMessage: {
      message: {
        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
        interactiveMessage: {
          header: { title: `🔥 ${settings.botName}`, hasMediaAttachment: true, imageMessage: img },
          body: {
            text:
              `╭━━〔 *${small(settings.botName)}* 〕━━⬣\n` +
              `┃ 👑 Owner   : ${settings.botOwner}\n` +
              `┃ ⚡ Prefix  : ${prefix}\n` +
              `┃ 📜 Cmds    : ${total}\n` +
              `┃ ⏱️ Runtime : ${uptime()}\n` +
              `┃ 🏷️ Version : ${settings.version}\n` +
              `╰━━━━━━━━━━━━━━⬣\n` +
              `👇 Bonyeza *Open Menu* kuchagua kategoria`,
          },
          footer: { text: `🔥 ${settings.botName}` },
          nativeFlowMessage: {
            buttons: [{
              name: 'single_select',
              buttonParamsJson: JSON.stringify({
                title: '📂 Open Menu',
                sections: [{ title: 'CATEGORIES', rows }],
              }),
            }],
          },
        },
      },
    },
  }, { quoted: message });

  await sock.relayMessage(chatId, msg.message, { messageId: msg.key.id });
}

function categoryText(g, prefix) {
  let t = `╭━━〔 ${g.emoji} *${g.name.toUpperCase()}* 〕━━⬣\n`;
  t += `┃ Total: *${g.cmds.length}* commands\n┃\n`;
  for (const c of g.cmds.slice().sort((a, b) => a.pattern.localeCompare(b.pattern))) {
    t += `┃ ▸ *${prefix}${c.pattern}*${c.desc ? `\n┃    _${String(c.desc).slice(0, 70)}_` : ''}\n`;
  }
  t += `╰━━━━━━━━━━━━━━⬣\n> 🔥 ${settings.botName}`;
  return t;
}

function textFallback(groups, prefix, total) {
  let t = `╭━━〔 *${settings.botName}* 〕━━⬣\n┃ 📜 Commands: ${total}\n┃ ⚡ Prefix: ${prefix}\n╰━━━━━━━━━━━━━━⬣\n\n`;
  for (const g of groups) t += `${g.emoji} *${g.name}* — ${g.cmds.length}\n   ${prefix}menu ${g.id}\n`;
  return t;
}

module.exports = {
  command: 'menu',
  aliases: ['help', 'cmd', 'commands', 'h', 'list', 'smenu', 'slidemenu'],
  category: 'general',
  description: 'Modern list menu',
  usage: '.menu [category|command]',

  async handler(sock, message, args, context = {}) {
    const chatId = context.chatId || message.key.remoteJid;
    const prefix = context.prefix || settings.prefixes[0];
    const cmds = collect();
    const groups = grouped(cmds);
    const arg = (args[0] || '').toLowerCase();

    // ── .menu <category> ──
    if (arg === 'all') {
      let t = '';
      for (const g of groups) t += categoryText(g, prefix) + '\n\n';
      return sock.sendMessage(chatId, { text: t.trim() }, { quoted: message });
    }
    if (arg) {
      const g = groups.find(x => x.id === arg || x.name.toLowerCase().startsWith(arg));
      if (g) {
        return sock.sendMessage(chatId, { text: categoryText(g, prefix) }, { quoted: message });
      }
      // ── .menu <command> ──
      const reg = global.botCommands;
      const cmd = reg && reg.get(arg);
      if (cmd) {
        const al = (cmd.alias || []).map(a => prefix + a).join(', ') || 'None';
        return sock.sendMessage(chatId, {
          text:
            `╭━━〔 📌 *COMMAND INFO* 〕━━⬣\n` +
            `┃ ⚡ *Command:* ${prefix}${cmd.pattern}\n` +
            `┃ 📝 *Desc:* ${cmd.desc || 'No description'}\n` +
            `┃ 📖 *Usage:* ${cmd.usage || prefix + cmd.pattern}\n` +
            `┃ 🏷️ *Category:* ${cmd.category || 'other'}\n` +
            `┃ 🔖 *Aliases:* ${al}\n` +
            `╰━━━━━━━━━━━━━━⬣`,
        }, { quoted: message });
      }
      return sock.sendMessage(chatId, {
        text: `❌ "${arg}" haipo.\n\n${textFallback(groups, prefix, cmds.length)}`,
      }, { quoted: message });
    }

    // ── .menu → carousel ──
    try {
      if (!generateWAMessageContent || !generateWAMessageFromContent) throw new Error('carousel unsupported');
      await sendCarousel(sock, chatId, message, groups, prefix, cmds.length);
    } catch (e) {
      console.error('[slidemenu] carousel failed, using text:', e.message);
      await sock.sendMessage(chatId, {
        image: { url: MENU_IMAGE },
        caption: textFallback(groups, prefix, cmds.length),
      }, { quoted: message }).catch(() =>
        sock.sendMessage(chatId, { text: textFallback(groups, prefix, cmds.length) }, { quoted: message }));
    }
  },
};
