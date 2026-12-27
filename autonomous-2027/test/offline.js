if ('serviceWorker' in navigator && window.isSecureContext && !window.CarTablet) {
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>document.getElementById('cacheState').textContent='오프라인 수업 준비 완료').catch(()=>document.getElementById('cacheState').textContent='오프라인 저장 실패 · 인터넷 연결 후 다시 여세요.');
}
