CREATE VIRTUAL TABLE IF NOT EXISTS `notes_fts` USING fts5(
  `note_id` UNINDEXED,
  `project_id` UNINDEXED,
  `title`,
  `content`,
  tokenize = 'unicode61 remove_diacritics 2'
);
