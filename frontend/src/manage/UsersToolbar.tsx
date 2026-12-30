import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DescriptionIcon from '@mui/icons-material/DescriptionOutlined';
import FileDownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import FilterListIcon from '@mui/icons-material/FilterList';
import SearchIcon from '@mui/icons-material/Search';
import ViewColumnIcon from '@mui/icons-material/ViewColumn';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  ColumnsPanelTrigger,
  FilterPanelTrigger,
  gridExpandedSortedRowIdsSelector,
  gridSortedRowIdsSelector,
  QuickFilter,
  QuickFilterControl,
  Toolbar,
  ToolbarButton,
  useGridApiContext,
  useGridSelector,
} from '@mui/x-data-grid';

export interface UsersToolbarProps {
  selected: ReadonlySet<number>;
  onSelectionChange: (ids: Set<number>) => void;
  isExporting: boolean;
  /** The ids come in the order of the table. */
  onExport: (ids: number[]) => void;
  onCopyEmails: (ids: number[]) => void;
  isZipping: boolean;
  onDownloadWaivers: (ids: number[]) => void;
  onDelete: () => void;
}

declare module '@mui/x-data-grid' {
  interface ToolbarPropsOverrides extends UsersToolbarProps {}
}

/** Above the users table: the search, and what can be done with the people selected. */
export function UsersToolbar({
  selected,
  onSelectionChange,
  isExporting,
  onExport,
  onCopyEmails,
  isZipping,
  onDownloadWaivers,
  onDelete,
}: UsersToolbarProps) {
  const apiRef = useGridApiContext();
  const found = useGridSelector(apiRef, gridExpandedSortedRowIdsSelector) as number[];
  const hasSelection = selected.size > 0;
  const isAllSelected = found.every((id) => selected.has(id));
  const foundCount = found.filter((id) => selected.has(id)).length;
  const hiddenCount = selected.size - foundCount;

  // Everyone selected, even those that the search hides now.
  const inOrder = () =>
    (gridSortedRowIdsSelector(apiRef) as number[]).filter((id) => selected.has(id));

  return (
    <Toolbar style={{ flex: '0 0 auto', flexWrap: 'wrap', gap: 8, padding: 12 }}>
      <QuickFilter expanded debounceMs={150} style={{ flex: '1 1 10rem' }}>
        <QuickFilterControl
          render={({ ref, slotProps, ...props }) => (
            <TextField
              {...props}
              inputRef={ref}
              size="small"
              placeholder="Search users"
              slotProps={{
                ...slotProps,
                htmlInput: { ...slotProps?.htmlInput, 'aria-label': 'Search users' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                  ...slotProps?.input,
                },
              }}
            />
          )}
        />
      </QuickFilter>
      <Tooltip title="Filters">
        <FilterPanelTrigger
          render={(props, state) => (
            <ToolbarButton {...props} aria-label="Filters">
              <Badge badgeContent={state.filterCount} color="primary" variant="dot">
                <FilterListIcon />
              </Badge>
            </ToolbarButton>
          )}
        />
      </Tooltip>
      <Tooltip title="Columns">
        <ColumnsPanelTrigger render={<ToolbarButton aria-label="Columns" />}>
          <ViewColumnIcon />
        </ColumnsPanelTrigger>
      </Tooltip>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, width: '100%' }}>
        {isAllSelected && hasSelection ? (
          <Button onClick={() => onSelectionChange(new Set())}>Clear selection</Button>
        ) : (
          <Button
            disabled={found.length === 0}
            onClick={() => onSelectionChange(new Set([...selected, ...found]))}
          >
            Select all ({found.length})
          </Button>
        )}
        {!isAllSelected && hasSelection && <Button onClick={() => onSelectionChange(new Set())}>Clear</Button>}
        <Box role="status" sx={{ flex: 1, minWidth: '8rem', color: 'text.secondary' }}>
          {hasSelection && `${selected.size} selected`}
          {hiddenCount > 0 && ` (${hiddenCount} not shown)`}
        </Box>
        <Button
          startIcon={<ContentCopyIcon />}
          disabled={!hasSelection}
          onClick={() => onCopyEmails(inOrder())}
        >
          Copy emails
        </Button>
        <Button
          startIcon={<DescriptionIcon />}
          disabled={!hasSelection}
          loading={isZipping}
          loadingPosition="start"
          onClick={() => onDownloadWaivers(inOrder())}
        >
          Download waivers
        </Button>
        <Button startIcon={<DeleteOutlineIcon />} disabled={!hasSelection} onClick={onDelete}>
          Delete
        </Button>
        <Button
          variant="contained"
          startIcon={<FileDownloadIcon />}
          disabled={!hasSelection}
          loading={isExporting}
          loadingPosition="start"
          onClick={() => onExport(inOrder())}
        >
          Export
        </Button>
      </Box>
    </Toolbar>
  );
}
