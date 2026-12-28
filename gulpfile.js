const { series, parallel, watch, src, dest } = require('gulp')
const { copyFileSync, mkdirSync } = require('node:fs')
const livereload = require('gulp-livereload')
const postcss = require('gulp-postcss')
const { default: zip } = require('gulp-zip')
const sass = require('gulp-sass')(require('sass'))
const esbuild = require('esbuild')
const autoprefixer = require('autoprefixer')
const cssnano = require('cssnano')
const { name } = require('./package.json')

function styles() {
  return src('styles/[^_]*.scss')
    .pipe(sass())
    .pipe(postcss([autoprefixer(), cssnano()]))
    .pipe(dest('assets/css'))
}

async function scripts() {
  await esbuild.build({
    entryPoints: ['scripts/menu.js', 'scripts/home.js', 'scripts/post.js', 'scripts/support.js', 'scripts/library.js', 'scripts/archive.js', 'scripts/highlighter.js'],
    outdir: 'assets/js',
    format: 'esm',
    bundle: true,
    external: ['./highlighter.js'],
    minify: true,
    target: 'es2020',
  })
}

function fonts(done) {
  mkdirSync('assets/fonts', { recursive: true })
  mkdirSync('assets/js', { recursive: true })
  for (const [family, variants] of Object.entries({
    'dm-sans': ['wght-normal'],
    newsreader: ['standard-normal', 'standard-italic'],
  })) {
    const dir = 'node_modules/@fontsource-variable/' + family
    for (const variant of variants) {
      const file = family + '-latin-' + variant + '.woff2'
      copyFileSync(dir + '/files/' + file, 'assets/fonts/' + file)
    }
    copyFileSync(dir + '/LICENSE', 'assets/fonts/' + family + '-LICENSE.txt')
  }
  copyFileSync('node_modules/highlight.js/LICENSE', 'assets/js/highlight-LICENSE.txt')
  done()
}

function zipper() {
  // Gulp 5 decodes as UTF-8 by default, which would corrupt images and fonts.
  return src(['*.hbs', 'partials/**/*.hbs', 'locales/*.json', 'assets/**/*', 'package.json', 'robots.txt', 'LICENSE.md'], {
    base: '.',
    encoding: false,
  })
    .pipe(zip(name + '.zip'))
    .pipe(dest('dist'))
}

function serve() {
  livereload.listen()
  watch('styles/**/*.scss', styles)
  watch('scripts/**/*.js', scripts)
  watch(['*.hbs', 'partials/**/*.hbs', 'locales/*.json', 'assets/**/*']).on('all', (_, file) => livereload.changed(file))
}

const build = parallel(styles, scripts, fonts)
exports.build = build
exports.zip = series(build, zipper)
exports.default = series(build, serve)
