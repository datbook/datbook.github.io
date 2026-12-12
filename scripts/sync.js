async function getLatestPost() {
  // Cách 1: Thử tải trực tiếp từ Substack
  try {
    const res = await fetch(`${FEED_URL}?t=${Date.now()}`, {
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

  // Cách 2: Lấy nguyên bản XML qua cổng trung gian AllOrigins (không bị cache cũ, không bị cắt nội dung)
  try {
    console.log('Đang tải XML mới nhất qua cổng trung gian AllOrigins...');
    const aoHost = ['api', 'allorigins', 'win'].join('.');
    const aoUrl = `https://${aoHost}/raw?url=${encodeURIComponent(FEED_URL + '?t=' + Date.now())}`;
    const aoRes = await fetch(aoUrl);
    if (aoRes.ok) {
      const xml = await aoRes.text();
      const post = parseXml(xml);
      if (post) return post;
    }
  } catch (e) {}

  // Cách 3: Dự phòng qua rss2json
  console.log('Chuyển sang cổng dự phòng rss2json...');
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
