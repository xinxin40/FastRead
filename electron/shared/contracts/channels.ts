export const CHANNELS = {
  // Settings
  SETTINGS_GET: 'fastread:settings:get',
  SETTINGS_SAVE: 'fastread:settings:save',
  SETTINGS_VALIDATE: 'fastread:settings:validate',

  // Library
  LIBRARY_LIST: 'fastread:library:list',
  LIBRARY_SEARCH: 'fastread:library:search',
  LIBRARY_IMPORT_ARXIV: 'fastread:library:importArxiv',

  // Project
  PROJECT_GET: 'fastread:project:get',
  PROJECT_OPEN: 'fastread:project:open',
  PROJECT_GET_PDF_PATH: 'fastread:project:getPdfPath',

  // Questions
  QUESTIONS_LIST: 'fastread:questions:list',
  QUESTIONS_GET_DETAIL: 'fastread:questions:getDetail',
  QUESTIONS_CREATE: 'fastread:questions:create',
  QUESTIONS_UPDATE_ANSWER: 'fastread:questions:updateAnswer',
  QUESTIONS_DELETE: 'fastread:questions:delete',
  QUESTIONS_SEND_TO_CHAT: 'fastread:questions:sendToChat',
  QUESTIONS_SAVE_CAPTURE: 'fastread:questions:saveCapture',

  // Annotations
  ANNOTATIONS_GET_GROUPS: 'fastread:annotations:getGroups',
  ANNOTATIONS_START_SESSION: 'fastread:annotations:startSession',
  ANNOTATIONS_ADD_RECT: 'fastread:annotations:addRect',
  ANNOTATIONS_NEXT_GROUP: 'fastread:annotations:nextGroup',
  ANNOTATIONS_UNDO: 'fastread:annotations:undo',
  ANNOTATIONS_DELETE_LAST: 'fastread:annotations:deleteLast',
  ANNOTATIONS_CLEAR_ALL: 'fastread:annotations:clearAll',
  ANNOTATIONS_TRANSLATE_NEW: 'fastread:annotations:translateNew',
  ANNOTATIONS_TRANSLATE_ALL: 'fastread:annotations:translateAll',

  // Chats
  CHATS_LIST_SESSIONS: 'fastread:chats:listSessions',
  CHATS_CREATE_SESSION: 'fastread:chats:createSession',
  CHATS_GET_SESSION: 'fastread:chats:getSession',
  CHATS_SEND_MESSAGE: 'fastread:chats:sendMessage',
  CHATS_SEARCH_HISTORY: 'fastread:chats:searchHistory',
  CHATS_CORRECT_CITATION: 'fastread:chats:correctCitation',
  CHATS_REGENERATE: 'fastread:chats:regenerate',
  CHATS_UPLOAD_ATTACHMENT: 'fastread:chats:uploadAttachment',
  CHATS_READ_ATTACHMENT: 'fastread:chats:readAttachment',
  CHATS_RENAME_SESSION: 'fastread:chats:renameSession',
  CHATS_PIN_SESSION: 'fastread:chats:pinSession',
  CHATS_DELETE_SESSION: 'fastread:chats:deleteSession',
  CHATS_GENERATE_TITLE: 'fastread:chats:generateTitle',

  // Summary
  SUMMARY_GET: 'fastread:summary:get',
  SUMMARY_GENERATE: 'fastread:summary:generate',

  // Search
  SEARCH_PAPER: 'fastread:search:paper',
  SEARCH_JUMP_CITATION: 'fastread:search:jumpToCitation',

  // Annotations - session
  ANNOTATIONS_CLEAR_SESSION: 'fastread:annotations:clearSession',

  // Events (main -> renderer)
  EVENT_QUESTIONS_CHANGED: 'fastread:event:questionsChanged',
  EVENT_IMPORT_PROGRESS: 'fastread:event:importProgress',
  EVENT_INDEX_BUILD_PROGRESS: 'fastread:event:indexBuildProgress',
  EVENT_TRANSLATION_CHUNK: 'fastread:event:translationChunk',
  EVENT_CHAT_CHUNK: 'fastread:event:chatChunk',
} as const
