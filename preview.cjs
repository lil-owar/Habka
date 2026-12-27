const base = require('./package.json').build
module.exports = {
  ...base,
  appId:'app.habka.preview',
  productName:'Habka Preview',
  extraMetadata:{productName:'Habka Preview',habkaPreview:true},
  directories:{...base.directories,output:'release/preview'},
  win:{...base.win,target:'dir'},
  publish:null,
}
