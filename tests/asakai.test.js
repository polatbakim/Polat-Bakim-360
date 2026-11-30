const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8')
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8')

test('Asakai ekranı menü, yetki ve sayfa görünümüyle sunulur', () => {
  assert.match(html, /data-view="asakai"/)
  assert.match(html, /id="asakaiView"/)
  assert.match(html, /name="page_asakai"/)
  assert.match(app, /renderDashboard\(\); renderAsakai\(\)/)
  assert.match(app, /asakai:'Asakai Takip'/)
  assert.match(app, /MANAGER_PAGES=\['dashboard','asakai'/)
})

test('mavi yaka ekranında dün biten işçilikler ve bugünün planı hesaplanır', () => {
  assert.match(app, /String\(labor\.finish\|\|''\)\.slice\(0,10\)===yesterdayKey/)
  assert.match(app, /String\(order\.scheduledDate\|\|order\.dueDate\|\|''\)\.slice\(0,10\)===todayKey/)
  assert.match(html, /Dün Bitirilen İşçilikler/)
  assert.match(html, /Bugüne Planlanan İşler/)
})

test('beyaz yaka ekranında geciken, bugün terminlenen ve yaklaşan takipler ayrılır', () => {
  assert.match(app, /followUpDueKind\(item\)==='overdue'/)
  assert.match(app, /followUpDueKind\(item\)==='today'/)
  assert.match(app, /date>todayKey&&date<=nextWeek/)
  assert.match(html, /Geciken İşler/)
  assert.match(html, /Bugün Terminlenenler/)
  assert.match(html, /Yaklaşan İşler/)
  assert.match(css, /\.asakai-grid\.three/)
})
