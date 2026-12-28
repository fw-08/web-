/* GameAtlas — 服务端接口封装（Node.js + MySQL） */
window.GA_API = (function () {
  'use strict';

  function request(path, options) {
    var config = Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {});
    return fetch('/api' + path, config).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) {
          var err = new Error((data && data.error) || ('请求失败（' + res.status + '）'));
          err.status = res.status;
          err.field = data && data.field;
          throw err;
        }
        return data;
      });
    });
  }

  return {
    get: function (path) { return request(path); },
    post: function (path, body) { return request(path, { method: 'POST', body: JSON.stringify(body || {}) }); },
    patch: function (path, body) { return request(path, { method: 'PATCH', body: JSON.stringify(body || {}) }); },
    del: function (path) { return request(path, { method: 'DELETE' }); }
  };
})();
