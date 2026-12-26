// The store methods the interface is allowed to call.
const METHODS = [
  'listProjects', 'home', 'setProjectCover', 'setProjectCoverStyle', 'trash', 'restoreFromTrash', 'placeDocument', 'search', 'listBoards', 'createBoard', 'getBoard', 'saveBoard', 'deleteBoard', 'restoreBoard', 'addSnippet', 'listSnippets', 'removeSnippet', 'createProject', 'renameProject', 'deleteProject', 'restoreProject', 'listDeletedProjects',
  'listDocuments', 'listDeletedDocuments', 'getDocument', 'createDocument', 'saveDocument', 'duplicateDocument',
  'moveDocument', 'setParent', 'deleteDocument', 'restoreDocuments', 'importAsset', 'importPdf', 'listReferences', 'updateReference',
  'purgeProject', 'purgeDocument', 'purgeBoard', 'emptyTrash', 'countExpired', 'purgeExpired', 'listRevisions', 'getRevision', 'restoreRevision',
]

module.exports = { METHODS }
