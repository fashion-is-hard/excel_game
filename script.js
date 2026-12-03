"use strict";

const SIZE = 9;
const CELL_COUNT = SIZE * SIZE;
const GRID_COLUMNS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GRID_ROWS = 40;
const MINE_COLUMNS = GRID_COLUMNS.length;
const MINE_CELL_COUNT = GRID_ROWS * MINE_COLUMNS;
const MINE_COUNT = 130;
const wonFormatter = new Intl.NumberFormat("ko-KR");

const statusLabel = document.querySelector("#sheet-status");
const summaryLabel = document.querySelector("#sheet-summary");

const sheets = ["sudoku", "mines", "guide"].map((name) => {
  const panel = document.querySelector(`#${name}-sheet`);

  return {
    panel,
    tab: document.querySelector(`#${name}-tab`),
    grid: document.querySelector(`#${name}-grid`),
    address: document.querySelector(`#${name}-address`),
    valueDisplay: panel.querySelector(".cell-value"),
  };
});

const [sudokuSheet, minesSheet, guideSheet] = sheets;
let activeSheet = sudokuSheet;
let sudoku;
let mines;

const arrowDirections = new Map([
  ["ArrowUp", [-1, 0]],
  ["ArrowDown", [1, 0]],
  ["ArrowLeft", [0, -1]],
  ["ArrowRight", [0, 1]],
]);

function cellAddress(index) {
  return `${GRID_COLUMNS[index % MINE_COLUMNS]}${Math.floor(index / MINE_COLUMNS) + 1}`;
}

function formatPercent(digit) {
  return digit ? `${digit}%` : "";
}

function shuffled(values) {
  const result = [...values];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function makeHeader(text, scope) {
  const header = document.createElement("th");
  header.textContent = text;
  if (scope) header.scope = scope;
  return header;
}

function updateCellValue(sheet) {
  if (!sheet.valueDisplay || !sheet.selection) return;

  if (sheet === minesSheet && mines.result) {
    sheet.valueDisplay.textContent = mines.result === "won"
      ? "확인했습니다, 축하드립니다."
      : "재검토 부탁드립니다.";
    return;
  }

  const { control, cell } = sheet.selection;
  sheet.valueDisplay.textContent = control instanceof HTMLInputElement
    ? control.value
    : (control ?? cell).textContent;
}

function selectCell(sheet, row, column, cell, control = null) {
  const previous = sheet.selection;

  if (previous) {
    sheet.rowHeaders[previous.row].classList.remove("is-active-header");
    sheet.columnHeaders[previous.column].classList.remove("is-active-header");
    previous.cell.classList.remove("is-selected");
  }

  sheet.selection = { row, column, cell, control };
  sheet.rowHeaders[row].classList.add("is-active-header");
  sheet.columnHeaders[column].classList.add("is-active-header");
  cell.classList.add("is-selected");
  sheet.address.value = `${GRID_COLUMNS[column]}${row + 1}`;
  updateCellValue(sheet);
}

function buildGrid(sheet, createControl) {
  const isSudoku = sheet === sudokuSheet;
  const offset = isSudoku ? 1 : 0;
  const playableRows = isSudoku ? SIZE : GRID_ROWS;
  const playableColumns = isSudoku ? SIZE : MINE_COLUMNS;

  sheet.cells = [];
  sheet.rowHeaders = [];
  sheet.columnHeaders = [];
  sheet.selection = null;

  const heading = document.createElement("tr");
  heading.append(makeHeader(""));

  for (const column of GRID_COLUMNS) {
    const header = makeHeader(column, "col");
    sheet.columnHeaders.push(header);
    heading.append(header);
  }

  sheet.grid.tHead.replaceChildren(heading);

  const body = sheet.grid.tBodies[0];
  body.replaceChildren();

  for (let row = 0; row < GRID_ROWS; row++) {
    const line = body.insertRow();
    const header = makeHeader(row + 1, "row");
    sheet.rowHeaders.push(header);
    line.append(header);

    for (let column = 0; column < GRID_COLUMNS.length; column++) {
      const cell = line.insertCell();
      const gameRow = row - offset;
      const gameColumn = column - offset;

      if (isSudoku && row <= SIZE && column <= SIZE) {
        cell.classList.add("report-cell");

        if (row === 0) {
          cell.classList.add("report-heading");
          cell.textContent = column === 0 ? "" : `Week${column}`;
        } else if (column === 0) {
          cell.classList.add("report-month");
          cell.textContent = `2026.${String(row).padStart(2, "0")}`;
        }
      }

      const isGameCell =
        gameRow >= 0 && gameRow < playableRows &&
        gameColumn >= 0 && gameColumn < playableColumns;

      if (!isGameCell) {
        cell.addEventListener("click", () => selectCell(sheet, row, column, cell));
        continue;
      }

      const index = gameRow * playableColumns + gameColumn;
      const control = createControl(index);
      cell.classList.add("game-cell");
      control.setAttribute("aria-label", `${GRID_COLUMNS[column]}${row + 1}`);

      const select = () => selectCell(sheet, row, column, cell, control);
      control.addEventListener("focus", select);
      control.addEventListener("click", select);
      control.addEventListener("contextmenu", select);
      control.addEventListener("input", select);

      control.addEventListener("keydown", (event) => {
        const direction = arrowDirections.get(event.key);
        if (!direction) return;

        event.preventDefault();

        const [rowOffset, columnOffset] = direction;
        const nextRow = gameRow + rowOffset;
        const nextColumn = gameColumn + columnOffset;

        if (
          nextRow >= 0 && nextRow < playableRows &&
          nextColumn >= 0 && nextColumn < playableColumns
        ) {
          sheet.cells[nextRow * playableColumns + nextColumn].control.focus();
        }
      });

      cell.append(control);
      sheet.cells.push({ cell, control });
    }
  }

  if (isSudoku) {
    // 맨 처음에는 표의 왼쪽 위 빈칸인 A1을 선택한다.
    selectCell(sheet, 0, 0, body.rows[0].cells[1]);
  } else {
    const firstCell = sheet.cells[0];
    selectCell(sheet, 0, 0, firstCell.cell, firstCell.control);
  }
}

function updateStatus() {
  if (!statusLabel || !summaryLabel || activeSheet === guideSheet) return;

  if (activeSheet === sudokuSheet) {
    const filled = sudoku.values.filter(Boolean).length;
    statusLabel.textContent = sudoku.status;
    summaryLabel.textContent = `배정 ${filled} / ${CELL_COUNT}`;
    return;
  }

  const opened = mines.opened.filter(Boolean).length;
  const marked = mines.marked.filter(Boolean).length;
  statusLabel.textContent = mines.status;
  summaryLabel.textContent =
    `점검 ${opened} / ${MINE_CELL_COUNT - MINE_COUNT} · 보류 ${marked} / ${MINE_COUNT}`;
}

function selectSheet(sheet, focusTab = false) {
  activeSheet = sheet;

  for (const item of sheets) {
    const selected = item === sheet;
    item.tab.setAttribute("aria-selected", String(selected));
    item.tab.tabIndex = selected ? 0 : -1;
    item.panel.hidden = !selected;
  }

  if (focusTab) sheet.tab.focus();
  updateStatus();
}

for (const [index, sheet] of sheets.entries()) {
  sheet.tab.addEventListener("click", () => selectSheet(sheet));

  sheet.tab.addEventListener("keydown", (event) => {
    let next;

    switch (event.key) {
      case "ArrowLeft":
        next = (index - 1 + sheets.length) % sheets.length;
        break;
      case "ArrowRight":
        next = (index + 1) % sheets.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = sheets.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    selectSheet(sheets[next], true);
  });
}

// 구역 배정 · 스도쿠

const BASE_PUZZLE = [
  "530070000",
  "600195000",
  "098000060",
  "800060003",
  "400803001",
  "700020006",
  "060000280",
  "000419005",
  "000080079",
];

function sudokuOrder() {
  return shuffled([0, 1, 2]).flatMap((group) =>
    shuffled([0, 1, 2]).map((offset) => group * 3 + offset)
  );
}

function createPuzzle() {
  const digits = [0, ...shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])];
  const rows = sudokuOrder();
  const columns = sudokuOrder();

  return rows.flatMap((row) =>
    columns.map((column) => digits[Number(BASE_PUZZLE[row][column])])
  );
}

function findConflicts(values) {
  const conflicts = new Set();

  function checkGroup(indices) {
    const seen = new Map();

    for (const index of indices) {
      const value = values[index];
      if (!value) continue;

      if (seen.has(value)) {
        conflicts.add(seen.get(value));
        conflicts.add(index);
      } else {
        seen.set(value, index);
      }
    }
  }

  for (let line = 0; line < SIZE; line++) {
    checkGroup(Array.from({ length: SIZE }, (_, i) => line * SIZE + i));
    checkGroup(Array.from({ length: SIZE }, (_, i) => i * SIZE + line));

    const top = Math.floor(line / 3) * 3;
    const left = (line % 3) * 3;

    checkGroup(Array.from({ length: SIZE }, (_, i) =>
      (top + Math.floor(i / 3)) * SIZE + left + (i % 3)
    ));
  }

  return conflicts;
}

function checkSudoku() {
  const result = sudokuSheet.valueDisplay;
  if (!result) return;

  if (sudoku.values.some((value) => value === 0)) {
    result.textContent = "잔여값 기입 부탁드립니다";
  } else if (findConflicts(sudoku.values).size > 0) {
    result.textContent = "오류 수정 요청드립니다.";
  } else {
    result.textContent = "확인했습니다, 축하드립니다.";
  }
}

function newSudoku() {
  const given = createPuzzle();
  sudoku = { values: [...given], status: "배정 대기" };

  buildGrid(sudokuSheet, (index) => {
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.readOnly = Boolean(given[index]);
    input.value = formatPercent(given[index]);

    function selectInputValue() {
      if (!input.readOnly) input.select();
    }

    input.addEventListener("focus", selectInputValue);
    input.addEventListener("click", selectInputValue);

    input.addEventListener("input", () => {
      const text = input.value.normalize("NFKC").trim();
      const match = text.match(/^([1-9])%?$/);

      // 한 자리 숫자와 3%처럼 퍼센트가 붙은 입력을 지원한다.
      if (text === "" || match) {
        sudoku.values[index] = match ? Number(match[1]) : 0;
      }

      // 허용 범위 밖의 값을 입력하면 기존 값을 복원한다.
      input.value = formatPercent(sudoku.values[index]);
      selectInputValue();

      sudoku.status = "배정 중";
      updateStatus();
    });

    return input;
  });

  for (const [index, { cell }] of sudokuSheet.cells.entries()) {
    cell.classList.toggle("is-given", Boolean(given[index]));
  }

  updateStatus();
}

// 구역 점검 · 지뢰찾기

function getNeighbors(index) {
  const row = Math.floor(index / MINE_COLUMNS);
  const column = index % MINE_COLUMNS;
  const neighbors = [];

  for (let r = Math.max(0, row - 1); r <= Math.min(GRID_ROWS - 1, row + 1); r++) {
    for (let c = Math.max(0, column - 1); c <= Math.min(MINE_COLUMNS - 1, column + 1); c++) {
      const neighbor = r * MINE_COLUMNS + c;
      if (neighbor !== index) neighbors.push(neighbor);
    }
  }

  return neighbors;
}

const neighborsByCell = Array.from({ length: MINE_CELL_COUNT }, (_, index) =>
  getNeighbors(index)
);

function placeMines(firstCell) {
  const safe = new Set([firstCell, ...neighborsByCell[firstCell]]);
  const candidates = Array.from({ length: MINE_CELL_COUNT }, (_, index) => index)
    .filter((index) => !safe.has(index));

  mines.locations = new Set(shuffled(candidates).slice(0, MINE_COUNT));
  mines.counts = neighborsByCell.map((neighbors) =>
    neighbors.filter((index) => mines.locations.has(index)).length
  );
}

function paintMines() {
  for (const [index, { cell, control }] of minesSheet.cells.entries()) {
    const open = mines.opened[index];
    const marked = mines.marked[index];
    const revealedMine = mines.result === "lost" && mines.locations.has(index);

    const coverAmount = mines.coverAmounts[index];
    const amount = open && mines.counts[index] > 0
      ? mines.counts[index] * 100_000
      : coverAmount;

    let symbol = `₩${wonFormatter.format(amount)}`;
    let description = open ? `점검 완료, ${symbol}` : `미점검, ${symbol}`;

    if (revealedMine) {
      symbol = "#ERROR!";
      description = "이상 구역";
    } else if (marked) {
      symbol = "#N/A";
      description = "보류";
    }

    cell.style.backgroundColor = "transparent";
    if (revealedMine) {
      control.style.color = "#0000ff";
    } else {
      control.style.color = open || marked ? "#000000" : "#9a9a9a";
    }
    control.style.textAlign = "right";
    control.style.paddingInline = "0.35rem";
    control.style.fontSize = "0.75rem";
    control.textContent = symbol;
    control.setAttribute("aria-label", `${cellAddress(index)} ${description}`);
  }

  updateCellValue(minesSheet);
  updateStatus();
}

function toggleMark(index) {
  if (mines.result || mines.opened[index]) return;

  mines.marked[index] = !mines.marked[index];
  mines.status = "점검 중";
  paintMines();
}

function openCell(index) {
  if (mines.result || mines.opened[index] || mines.marked[index]) return;
  if (!mines.locations) placeMines(index);

  if (mines.locations.has(index)) {
    mines.result = "lost";
    mines.status = `${cellAddress(index)} 이상 구역 발견 · 점검 종료`;
    paintMines();
    return;
  }

  const pending = [index];

  while (pending.length) {
    const current = pending.pop();
    if (mines.opened[current] || mines.marked[current]) continue;

    mines.opened[current] = true;

    if (mines.counts[current] === 0) {
      pending.push(...neighborsByCell[current]);
    }
  }

  if (mines.opened.filter(Boolean).length === MINE_CELL_COUNT - MINE_COUNT) {
    mines.result = "won";
    mines.status = "구역 점검 완료";
  } else {
    mines.status = "점검 중";
  }

  paintMines();
}

function newMines() {
  mines = {
    locations: null,
    counts: [],
    coverAmounts: Array.from({ length: MINE_CELL_COUNT }, () =>
      Math.floor(Math.random() * 9_999) + 1
    ),
    opened: Array(MINE_CELL_COUNT).fill(false),
    marked: Array(MINE_CELL_COUNT).fill(false),
    result: null,
    status: "점검 대기",
  };

  buildGrid(minesSheet, (index) => {
    const button = document.createElement("button");
    button.type = "button";

    button.addEventListener("click", () => openCell(index));

    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      toggleMark(index);
    });

    return button;
  });

  paintMines();
}

newSudoku();
newMines();
selectSheet(sudokuSheet);

document.addEventListener("keydown", (event) => {
  const isCheckShortcut =
    event.shiftKey &&
    event.key === "Enter" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey;

  if (
    !isCheckShortcut ||
    event.isComposing ||
    activeSheet !== sudokuSheet
  ) {
    return;
  }

  event.preventDefault();
  if (!event.repeat) checkSudoku();
});
