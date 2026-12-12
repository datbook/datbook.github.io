const fs = require('fs');
const path = require('path');

const SUBDOMAIN = 'toituhoc';
const DOMAIN = ['substack', 'com'].join('.');
const FEED_URL = `https://${SUBDOMAIN}.${DOMAIN}/feed`;
const POSTS_DIR = path.join(process.cwd(), '_posts');

async function getLatestPost() {
  // Cách 1: Thử tải trực tiếp kèm header giống trình duyệt thật
  try {
    const res = await fetch(FEED_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*'
      }
    });
    if (res.ok) {
      const xml = await res.text();
      const post = parseXml(xml);
      if (post) return post;
    }
  } catch (e) {}

  // Cách 2: Nếu bị chặn 403, tự động lấy qua proxy trung gian rss2json
  console.log('Truy cập trực tiếp bị chặn 403, đang chuyển sang lấy qua cổng trung gian...');
  const proxyHost = ['api', 'rss2json', 'com'].join('.');
  const proxyUrl = `https://${proxyHost}/v1/api.json?rss_url=${encodeURIComponent(FEED_URL)}`;
  const proxyRes = await fetch(proxyUrl);
  const data = await proxyRes.json();

  if (data.status === 'ok' && data.items && data.items.length > 0) {
    const item = data.items[0];
    return {
      title: item.title.trim(),
      link: item.link.trim(),
      pubDate: new Date(item.pubDate.replace(' ', 'T') + 'Z'),
      htmlContent: item.content || item.description || ''
    };
  }

  return null;
}

function parseXml(xml) {
  const itemMatch = xml.match(/<item>([\s\S]*?)<\/item>/);
  if (!itemMatch) return null;
  const item = itemMatch[1];

  const titleMatch = item.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || item.match(/<title>(.*?)<\/title>/);
  const title = titleMatch ? titleMatch[1].trim() : 'Bài viết mới';
  const link = item.match(/<link>(.*?)<\/link>/)[1].trim();
  const pubDate = new Date(item.match(/<pubDate>(.*?)<\/pubDate>/)[1]);
  const contentMatch = item.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);
  const htmlContent = contentMatch ? contentMatch[1] : '';

  return { title, link, pubDate, htmlContent };
}

async function run() {
  console.log('Đang kiểm tra bài mới từ:', FEED_URL);
  const post = await getLatestPost();

  if (!post) {
    console.error('Không thể lấy dữ liệu bài viết từ RSS.');
    process.exit(1);
  }

  const { title, link, pubDate, htmlContent } = post;
  console.log('Tìm thấy bài viết:', title);

  // Tạo tên file chuẩn Jekyll: YYYY-MM-DD-slug.md
  const dateStr = pubDate.toISOString().split('T')[0];
  const slug = link.split('/p/')[1]?.replace(/[^a-z0-9-]/gi, '') || 'post';
  const filePath = path.join(POSTS_DIR, `${dateStr}-${slug}.md`);

  // Nếu bài đã tồn tại thì dừng lại để tránh đăng trùng lên Facebook
  if (fs.existsSync(filePath)) {
    console.log('Bài viết này đã được đồng bộ trước đó:', filePath);
    return;
  }

  // 1. Lưu bài viết lên GitHub Pages
  if (!fs.existsSync(POSTS_DIR)) fs.mkdirSync(POSTS_DIR, { recursive: true });
  const mdContent = `---\nlayout: post\ntitle: "${title.replace(/"/g, '\\"')}"\ndate: ${pubDate.toISOString()}\ncanonical_url: "${link}"\n---\n\n${htmlContent}\n`;
  fs.writeFileSync(filePath, mdContent, 'utf8');
  console.log('Đã lưu bài mới vào GitHub Pages:', filePath);

  // 2. Chuyển nội dung sang văn bản sạch và đăng lên Facebook Page
  const plainText = htmlContent
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

  const fbMessage = `${title.toUpperCase()}\n\n${plainText}\n\n👉 Đọc bản gốc tại: ${link}`;
  const fbHost = ['graph', 'facebook', 'com'].join('.');
  const fbUrl = `https://${fbHost}/v21.0/${process.env.FB_PAGE_ID}/feed`;

  const fbRes = await fetch(fbUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: fbMessage,
      link: link,
      access_token: process.env.FB_PAGE_TOKEN
    })
  });

  const fbData = await fbRes.json();
  if (fbData.id) {
    console.log('Đã đăng lên Facebook Page thành công! Post ID:', fbData.id);
  } else {
    console.error('Lỗi đăng Facebook:', fbData);
    process.exit(1);
  }
}

run();
