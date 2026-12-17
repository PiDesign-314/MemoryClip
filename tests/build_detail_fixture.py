from pathlib import Path
import json, re,base64
ROOT=Path(__file__).resolve().parents[1]
image='data:image/png;base64,'+base64.b64encode((ROOT/'tests/detail-source.png').read_bytes()).decode()
paragraphs=[
 '保存灵感时，截图能帮我们留下当时看到的画面，而标题、来源和时间让资料在以后仍然可追溯。',
 '为每条收藏写下一点上下文：它解决了什么问题，适合用于哪一个项目，还有哪些细节值得再次查看。',
 '将相近主题放入同一个合集，再用标签连接不同来源的内容。这样，单条收藏就能逐渐变成可复用的设计参考。',
 '先阅读摘要，判断是否需要深入；再展开正文，找回原先的描述。个人备注独立保存，在分享时由自己决定是否包含。',
 '导出前检查来源、保存时间和内容范围。网页预览只反映保存时的可见区域，完整的动态内容仍以原网页为准。']
data={'memories':[
 {'id':'sample','type':'page','title':'让灵感收藏，成为可复用的设计参考','url':'https://example.org/design-memory?from=fixture','site':'example.org','createdAt':'2026-11-28T06:30:00Z','content':'\n\n'.join(paragraphs*3),'summary':'把灵感留下来，也留下它的上下文。用网页预览、个人备注和相关记忆，将零散收藏整理成能再次使用的设计参考。','tags':['设计参考','知识整理'],'aiStatus':'local','previewImage':image,'previewOrigin':'cover','collectionIds':['design'],'note':'仅用于测试的个人备注，不应默认导出'},
 {'id':'related','type':'region','title':'把设计参考整理成一个轻量的工作流','url':'https://example.org/workflow','site':'example.org','createdAt':'2026-11-27T05:00:00Z','content':'如何整理设计参考与项目线索。','summary':'用统一的合集和清晰的上下文，把散落的设计参考连接起来。','tags':['设计参考'],'collectionIds':['design'],'image':image,'note':''},
 {'id':'legacy','type':'page','title':'旧记忆仍然可以阅读','url':'https://example.org/legacy','site':'example.org','createdAt':'2026-11-26T05:00:00Z','content':'这是一条没有图片的旧记忆。保存的文字仍可以预览、添加备注和导出。','summary':'旧数据无需迁移。','tags':[],'collectionIds':[],'note':''},
 {'id':'unrelated','type':'page','title':'糖醋排骨的烹饪步骤','url':'https://example.org/cook','site':'example.org','createdAt':'2026-11-26T05:00:00Z','content':'锅铲调料火候。','summary':'厨房菜谱。','tags':['美食'],'collectionIds':[],'note':''}],
 'collections':[{'id':'design','name':'设计参考'},{'id':'work','name':'项目资料'}],
 'previewSettings':{'embed':False,'autoCover':False},
 'aiSettings':{'enabled':False,'endpoint':'','model':'','apiKey':''}}
(ROOT/'tests/detail-fixture-data.js').write_text('globalThis.detailFixtureData='+json.dumps(data,ensure_ascii=False)+';\n',encoding='utf-8')
for page in ('detail','export','library'):
 html=(ROOT/f'extension/{page}.html').read_text(encoding='utf-8')
 html=re.sub(r'(href|src)="((?:[^/":]+\.(?:css|js)|icons/[^"]+))"',lambda m: f'{m[1]}="../extension/{m[2]}"',html)
 html=html.replace('<script src="../extension/shared.js">','<script src="detail-fixture-data.js"></script><script src="detail-mock.js"></script><script src="../extension/shared.js">')
 html=html.replace('</body>',f'<pre id="test-results" hidden>RUNNING</pre><script src="{page}-fixture.js"></script></body>')
 (ROOT/f'tests/{page}-fixture.html').write_text(html,encoding='utf-8')
