// CloudFront Function, viewer request. Redirects www to the apex, then maps a
// page's path to the file Astro built: /cv and /cv/ both to /cv/index.html.
// A path whose last segment has a dot is a file and passes through.
function handler(event) {
  var request = event.request
  var host = request.headers.host.value
  var uri = request.uri

  if (host.startsWith('www.')) {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: 'https://' + host.slice(4) + uri } },
    }
  }

  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html'
  } else if (!uri.split('/').pop().includes('.')) {
    request.uri = uri + '/index.html'
  }
  return request
}
