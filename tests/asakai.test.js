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
  assert.match(app, /laborDateKeys\.has\(String\(labor\.finish\|\|''\)\.slice\(0,10\)\)/)
  assert.match(app, /String\(order\.scheduledDate\|\|order\.dueDate\|\|''\)\.slice\(0,10\)===todayKey/)
  assert.doesNotMatch(app, /order\.status!=='İptal'&&order\.status!=='Tamamlandı'&&String\(order\.scheduledDate/)
  assert.match(html, /Dün Bitirilen İşçilikler/)
  assert.match(html, /Bugüne Planlanan İşler/)
})

test('pazartesi önceki cuma ve cumartesi işçilikleri birlikte gösterilir', () => {
  assert.match(app, /monday=now\.getDay\(\)===1/)
  assert.match(app, /monday\?\[-3,-2\]:\[-1\]/)
  assert.match(app, /Cuma ve Cumartesi Bitirilen İşçilikler/)
  assert.match(app, /Cuma–Cumartesi işçiliği/)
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
