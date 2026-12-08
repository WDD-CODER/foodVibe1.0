import type { MenuImportRecord } from '@schemas/entities/menu-import.schema'

/** Plan 882: the stored shapes of a kept menu import; the schema is the one source. */
export type { MenuImportRecord, MenuImportRow, MenuImportRowState } from '@schemas/entities/menu-import.schema'

/** The part of an import the page decides; the rest is stamped by the data service and the server. */
export type MenuImport = Pick<
  MenuImportRecord,
  '_id' | 'businessId' | 'createdBy' | 'createdAt' | 'updatedAt' | 'sourceFileId' | 'fileName' | 'rows' | 'done'
>

export type MenuImportChange = Pick<MenuImport, '_id' | 'createdAt' | 'sourceFileId' | 'fileName' | 'rows' | 'done'>

/** The in-memory note the recipe builder leaves when a row's recipe is saved without going back by itself. */
export const MENU_IMPORT_SAVED_NOTE = 'menu-import-saved:'
