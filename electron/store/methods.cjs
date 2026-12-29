// The store methods the interface is allowed to call.
const METHODS = [
  'saveGroup', 'deleteGroup', 'groupProject', 'pinProject', 'markOpened', 'listProjects', 'home', 'setProjectCover', 'setProjectCoverStyle', 'trash', 'restoreFromTrash', 'placeDocument', 'search', 'listBoards', 'createBoard', 'getBoard', 'saveBoard', 'deleteBoard', 'restoreBoard', 'addDraft', 'listDrafts', 'removeDraft', 'addSnippet', 'listSnippets', 'removeSnippet', 'saveProjectDetails', 'createProject', 'renameProject', 'deleteProject', 'restoreProject', 'listDeletedProjects',
  'listDocuments', 'listDeletedDocuments', 'getDocument', 'createDocument', 'saveDocument', 'duplicateDocument',
  'moveDocument', 'setParent', 'deleteDocument', 'restoreDocuments', 'importAsset', 'importPdf', 'listReferences', 'updateReference',
  'listCharacters', 'createCharacter', 'saveCharacter', 'moveCharacter', 'deleteCharacter', 'restoreCharacter', 'createRelationship', 'saveRelationship', 'deleteRelationship',
  'sectionContents', 'addSection', 'removeSection', 'setCharacterPeek',
  'purgeProject', 'purgeDocument', 'purgeBoard', 'purgeCharacter', 'emptyTrash', 'countExpired', 'purgeExpired', 'listRevisions', 'getRevision', 'restoreRevision',
]

module.exports = { METHODS }
