import pathlib, glob
H = pathlib.Path(__file__).parent
R = lambda p: (H / p).read_text()
css = R('page/app.css').replace('@@DARK@@', R('page/dark.css').split('*/', 1)[1].strip())
js = '\n'.join('/* @file ' + pathlib.Path(f).name + ' */\n' + pathlib.Path(f).read_text() for f in sorted(glob.glob(str(H / 'src/*.js'))))   # the markers let the source be split again from the live page
assert '</script' not in js.lower(), 'script end tag inside the code'
page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' + R('page/head.html') + '<style>\n' + css + '</style>\n</head><body>\n' + R('page/body.html') + '<script>\n' + js + '</script>\n</body></html>\n'
(H / 'dist').mkdir(exist_ok=True); (H / 'dist/index.html').write_text(page); print('built', len(page))
