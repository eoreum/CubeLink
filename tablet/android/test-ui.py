from playwright.sync_api import sync_playwright
import os
from pathlib import Path
xml='<xml xmlns="https://developers.google.com/blockly/xml"><block type="cubelink_start"><next><block type="cubelink_forever"><statement name="DO"><block type="cubelink_servo_smooth_simple"><field name="PIN">6</field><field name="ANGLE">90</field><field name="SEC">1</field><next><block type="cubelink_servo_smooth_simple"><field name="PIN">6</field><field name="ANGLE">120</field><field name="SEC">1</field></block></next></block></statement></block></next></block></xml>'
import http.server, threading, functools
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=os.environ.get('TABLET_TEST_ROOT',str(Path(__file__).resolve().parents[2]/'dist'))));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'),args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 page=b.new_page(viewport={'width':1024,'height':768},has_touch=True)
 page.on('pageerror',lambda e:print('PAGE ERROR',e,flush=True))
 page.add_init_script('localStorage.setItem("cubelink-missions-v1-0",'+repr(xml)+');')
 root='http://127.0.0.1:%d/'%server.server_port
 for path in ['home.html','index.html?mode=sim','index.html?mode=usb','classic/index.html']:
  page.goto(root+path)
  if 'index' in path:page.wait_for_function("document.querySelector('#run')?.disabled===false")
  for w,h in [(960,600),(600,960),(1024,768),(768,1024),(1280,800),(1920,1080)]:
   page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(100)
   dims=page.evaluate('''() => [innerWidth,document.documentElement.scrollWidth, ...[...document.querySelectorAll('.tablet-nav button')].map(b=>Math.ceil(b.getBoundingClientRect().right))]''')
   assert max(dims)<=w+1,(path,w,h,dims)
  print('layout passed',path,flush=True)
 for path in (['original/index.html'] if os.environ.get('TABLET_COMPARE_ORIGINAL') else [])+['classic/index.html']:
  page.goto(root+path);page.wait_for_function("!document.getElementById('run').disabled");page.locator('#run').click()
  page.wait_for_timeout(5700)
  print(path,page.locator('#status').inner_text(),page.locator('#stop').is_enabled(),flush=True)
  assert page.locator('#stop').is_enabled()==path.startswith('classic')
  if path.startswith('classic'):
   page.locator('#stop').click();page.wait_for_function("!document.getElementById('run').disabled")
   page.locator('#run').click();page.wait_for_timeout(3300);assert page.locator('#stop').is_enabled();page.locator('#stop').click()
