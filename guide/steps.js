/*
  Content for the data cleaning field guide.
  Edit this file to change wording or syntax. app.js turns it into the page.

  Problem fields:
    id, title, req (true shows a "Required" tag), prob (what goes wrong), fix (what to do)
    py        Python code
    sql       one SQL snippet that works in PostgreSQL and MySQL
    pg / my   separate SQL snippets when the two databases differ
    pgnote / mynote / note   short remark shown under the code
    xl        Excel steps (array of strings). `code` and **bold** are supported.
    srch      phrases to search for more examples
*/
const R = String.raw;

window.INTRO = "Work through the steps in order, or open any step from the list when you are already partway through. Each problem shows the syntax for Python (pandas), SQL (PostgreSQL and MySQL), and Excel. Items tagged Required should not be skipped.";

window.STEPS = [

/* ------------------------------------------------------------ 1 */
{
  title: "Understand the data",
  notice: "You have a new dataset and are unsure what it is for, what one row represents, or what the columns mean.",
  problems: [
    {
      id: "1.1", title: "Define the purpose and the grain",
      prob: "Without a stated purpose you cannot judge which problems matter. Without a stated grain (what one row represents) you cannot tell a duplicate from a legitimate repeat.",
      fix: "Complete two sentences: \"This data is for ___.\" and \"One row represents one ___.\" Then test the second sentence by comparing the total row count with the unique ID count.",
      py: R`len(df)                    # total rows
df["order_id"].nunique()   # equal to len(df) if one row = one order`,
      sql: R`SELECT COUNT(*) AS total_rows,
       COUNT(DISTINCT order_id) AS unique_ids
FROM table_name;`,
      xl: [
        "Copy the ID column to a new sheet.",
        "Select the column and choose **Data > Remove Duplicates**.",
        "Compare the number of rows left with the original count. If they differ, one row is not one record of the thing you named.",
        "In Microsoft 365 you can instead compare `=ROWS(UNIQUE(A2:A1000))` with `=ROWS(A2:A1000)`."
      ],
      srch: ["pandas nunique", "SQL COUNT DISTINCT", "Excel UNIQUE function"]
    },
    {
      id: "1.2", title: "Test your assumptions and set acceptance checks",
      prob: "Every analysis depends on conditions you rarely state, such as unique IDs or a single time zone. When one is false, results are wrong without any error.",
      fix: "Write down 3 to 5 assumptions (for example: \"order_id is unique\", \"timestamps are in one time zone\", \"amounts are in one currency\") and test each. Also write 2 to 3 acceptance checks that define \"good enough\" (for example: \"no null customer_id\", \"total within 0.5% of the source report\"). Step 10 re-runs them.",
      py: R`df["order_id"].is_unique                               # IDs unique?
df["currency"].value_counts()                          # one currency?
df["created_at"].dt.hour.value_counts().sort_index()   # realistic peak hours?`,
      sql: R`SELECT COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_ids
FROM table_name;                       -- expect 0

SELECT currency, COUNT(*) AS n
FROM table_name
GROUP BY currency;                     -- expect one row`,
      note: "Hour of day: use EXTRACT(HOUR FROM created_at) in PostgreSQL or HOUR(created_at) in MySQL, then GROUP BY it.",
      xl: [
        "Duplicate IDs: `=COUNTA(A2:A1000)-ROWS(UNIQUE(A2:A1000))` should return 0.",
        "Currencies: select the currency column and choose **Insert > PivotTable**. Put the column in Rows and in Values (Count).",
        "Time zone: add a helper column with `=HOUR(B2)` and summarize it with a PivotTable. Activity should peak at realistic hours.",
        "Write the acceptance checks on a sheet named **Checks** so you can reuse them in step 10."
      ],
      srch: ["pandas is_unique", "SQL find duplicates GROUP BY HAVING", "Excel PivotTable count"]
    },
    {
      id: "1.3", title: "Identify the data owner and get the data dictionary",
      prob: "Column names are often misleading (what does status = 2 mean?). Guessing leads to confident but wrong analysis.",
      fix: "Identify the data owner, the person or team who maintains the source. Get the data dictionary, a document listing each column's meaning, type, allowed values, and units. If none exists, start one and ask the owner to fill in the meanings.",
      py: R`dictionary = pd.DataFrame({
    "column": df.columns,
    "dtype": df.dtypes.astype(str).values,
    "example": df.iloc[0].values,
    "meaning": ""
})
dictionary.to_csv("data_dictionary.csv", index=False)`,
      pg: R`SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'table_name';`,
      my: R`SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'table_name';`,
      xl: [
        "Add a sheet named **Data Dictionary** with the headers Column, Type, Example, Meaning, Allowed values, Unit.",
        "Copy your data's header row, then paste it into the Column header's first cell using **Paste Special > Transpose**.",
        "Fill in Type and Example from the data, and send the sheet to the owner to complete Meaning, Allowed values, and Unit."
      ],
      srch: ["data dictionary template", "information_schema.columns", "pandas dtypes"]
    }
  ],
  watch: [
    { what: "Assuming the grain instead of testing it.", why: "An \"orders\" table is often really an order-line or event table. Deduplicating or summing at the wrong grain silently changes your totals." },
    { what: "Skipping the data dictionary.", why: "Without it you are guessing what codes and flags mean, and a wrong guess carries through every later step." }
  ],
  done: [
    "Purpose and grain are written as two sentences",
    "Each assumption has been tested and the result noted",
    "Acceptance checks are written down",
    "Data owner identified and data dictionary started"
  ]
},

/* ------------------------------------------------------------ 2 */
{
  title: "Preserve the raw data",
  notice: "You are about to open or load a file for the first time, or IDs and dates look different from the source.",
  problems: [
    {
      id: "2.1", title: "Always work on a copy", req: true,
      prob: "Cleaning the original destroys your only reference. You can no longer audit a change, undo a mistake, or re-run the process.",
      fix: "Keep the original file or table read-only and do all cleaning on a copy. Never modify the raw file or table in place.",
      py: R`import shutil, os

shutil.copy("raw/data.csv", "work/data.csv")   # work on this copy
os.chmod("raw/data.csv", 0o444)                # make the original read-only`,
      sql: R`CREATE TABLE data_work AS
SELECT * FROM data_raw;
-- Clean data_work. Never run UPDATE or DELETE on data_raw.`,
      note: "If you can, ask your database admin for read-only access to the raw table.",
      xl: [
        "Open the file and choose **File > Save As** to make a working copy.",
        "On the original, choose **File > Info > Protect Workbook > Always Open Read-Only**.",
        "Do all cleaning in the copy."
      ],
      srch: ["shutil copy file python", "CREATE TABLE AS SELECT", "Excel mark as final read-only"]
    },
    {
      id: "2.2", title: "Load everything as text so nothing is converted on import",
      prob: "Loaders guess each column's type and change values as they do. Leading zeros disappear (00421 becomes 421), long IDs lose precision, and text such as 1-2 becomes a date.",
      fix: "Load every column as text first, then convert types deliberately in step 5.",
      py: R`df = pd.read_csv("data.csv", dtype=str)                          # every column as text
df = pd.read_csv("data.csv", dtype={"zip_code": str, "sku": str})   # or only chosen columns`,
      pg: R`CREATE TABLE data_raw (id text, zip_code text, amount text);

\copy data_raw FROM 'data.csv' WITH (FORMAT csv, HEADER true)`,
      my: R`CREATE TABLE data_raw (id VARCHAR(50), zip_code VARCHAR(20), amount VARCHAR(50));

LOAD DATA LOCAL INFILE 'data.csv' INTO TABLE data_raw
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  IGNORE 1 LINES;`,
      xl: [
        "Do not double-click the file. Go to **Data > From Text/CSV** and pick it.",
        "In the preview window, set **Data Type Detection** to **Do not detect data types**.",
        "Click **Transform Data**, select all columns, and set **Data Type** to **Text**.",
        "Click **Close & Load**."
      ],
      srch: ["pandas read_csv dtype str", "PostgreSQL COPY csv", "MySQL LOAD DATA INFILE", "Excel Power Query From Text/CSV"]
    },
    {
      id: "2.3", title: "Set the file encoding",
      prob: "Garbled characters such as \"Ã©\" mean the file was read with the wrong character encoding. Text then fails to match in later steps.",
      fix: "Read the file as UTF-8. If that raises an error or still looks wrong, try Windows-1252.",
      py: R`df = pd.read_csv("data.csv", dtype=str, encoding="utf-8")
# if that fails or text looks garbled:
df = pd.read_csv("data.csv", dtype=str, encoding="cp1252")`,
      pg: R`\copy data_raw FROM 'data.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')`,
      my: R`LOAD DATA LOCAL INFILE 'data.csv' INTO TABLE data_raw
  CHARACTER SET utf8mb4
  FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
  IGNORE 1 LINES;`,
      xl: [
        "In the **From Text/CSV** window, open the **File Origin** dropdown.",
        "Choose **65001: Unicode (UTF-8)**. If characters still look wrong, try **1252: Western European (Windows)**.",
        "Confirm the preview looks right, then load."
      ],
      srch: ["pandas read_csv encoding", "UnicodeDecodeError utf-8 fix", "Excel CSV UTF-8 import"]
    },
    {
      id: "2.4", title: "Record the baseline", req: true,
      prob: "Without a starting row count you cannot prove later that cleaning removed only what you meant to remove.",
      fix: "Write down the row count, column count, file name, and date received.",
      py: R`print(df.shape)   # (rows, columns)`,
      sql: R`SELECT COUNT(*) AS row_count FROM data_raw;`,
      xl: [
        "After loading, note the row count shown at the bottom of the Power Query window, or select a column and read **Count** in the status bar.",
        "Record it with the file name and date on your Issue Log sheet or in a notes file."
      ],
      srch: ["pandas shape", "SQL COUNT(*)"]
    },
    {
      id: "2.5", title: "Remove or mask sensitive columns before sharing a copy",
      prob: "Names, emails, and phone numbers should not travel with every working copy.",
      fix: "Share a version without the sensitive columns, and keep the full version restricted.",
      py: R`shared = df.drop(columns=["email", "phone"])
shared.to_csv("shared/data_shared.csv", index=False)`,
      sql: R`CREATE VIEW data_shared AS
SELECT id, city, amount      -- list only the columns others should see
FROM data_work;`,
      xl: [
        "Duplicate the sheet.",
        "In the duplicate, select the sensitive columns, right-click, and choose **Delete**.",
        "Share only the duplicate."
      ],
      srch: ["pandas drop columns", "CREATE VIEW SQL", "data masking basics"]
    }
  ],
  watch: [
    { what: "Opening a CSV by double-clicking it in Excel.", why: "Excel guesses each column's type as it opens the file. It drops leading zeros, rounds numbers beyond 15 digits into scientific notation, and turns text like 1-2 or MARCH1 into dates. Saving writes those changes back permanently." },
    { what: "Overwriting the original.", why: "Once the original is changed you can no longer audit or undo anything, and you cannot tell what the raw data said." }
  ],
  done: [
    "The original is read-only and untouched",
    "IDs and codes kept their leading zeros",
    "Text displays correctly, with no garbled characters",
    "The baseline row count is recorded"
  ]
},

/* ------------------------------------------------------------ 3 */
{
  title: "Profile the data",
  notice: "You need to understand what the data contains before changing anything.",
  problems: [
    {
      id: "3.1", title: "Check the shape and data types",
      prob: "Types reveal problems early: a numeric column stored as text, or a date stored as a string.",
      fix: "List every column with its type, and note the ones that look wrong.",
      py: R`df.shape
df.dtypes
df.info()`,
      pg: R`SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'table_name';`,
      my: R`DESCRIBE table_name;`,
      xl: [
        "Select the data and choose **Data > From Table/Range** to open the Power Query editor.",
        "On the **View** tab, tick **Column quality**, **Column distribution**, and **Column profile**.",
        "Read each column's type icon, and its percentages of valid, error, and empty values.",
        "Numbers that are left-aligned on the sheet are usually stored as text."
      ],
      srch: ["pandas info dtypes", "MySQL DESCRIBE", "Excel Power Query column profile"]
    },
    {
      id: "3.2", title: "Inspect the first, last, and random rows",
      prob: "Notes, totals, and repeated headers often sit at the top or bottom of an export, and summary statistics will not show them.",
      fix: "Look at 10 rows from the top, the bottom, and a random sample.",
      py: R`df.head(10)
df.tail(10)
df.sample(10, random_state=1)`,
      pg: R`SELECT * FROM table_name LIMIT 10;
SELECT * FROM table_name ORDER BY id DESC LIMIT 10;
SELECT * FROM table_name ORDER BY random() LIMIT 10;`,
      my: R`SELECT * FROM table_name LIMIT 10;
SELECT * FROM table_name ORDER BY id DESC LIMIT 10;
SELECT * FROM table_name ORDER BY RAND() LIMIT 10;`,
      xl: [
        "Press `Ctrl+Home` to see the top and `Ctrl+End` to jump to the last used cell.",
        "For a random sample, add a helper column with `=RAND()`, sort by it, and read the first 10 rows.",
        "Delete the helper column afterwards."
      ],
      srch: ["pandas head tail sample", "SQL random rows", "Excel RAND sort"]
    },
    {
      id: "3.3", title: "Count nulls and distinct values",
      prob: "Null counts show where data is missing, and distinct counts show whether a column behaves like an ID, a category, or free text.",
      fix: "Count nulls and distinct values for every column.",
      py: R`df.isna().sum()
df.nunique()`,
      sql: R`SELECT COUNT(*)                        AS total_rows,
       COUNT(*) - COUNT(column_name)   AS null_count,
       COUNT(DISTINCT column_name)     AS distinct_count
FROM table_name;`,
      note: "Placeholders such as \"N/A\" or -999 are not counted as nulls until you convert them in step 6.",
      xl: [
        "Blanks: `=COUNTBLANK(A2:A1000)`.",
        "Distinct values: `=ROWS(UNIQUE(A2:A1000))` in Microsoft 365.",
        "Alternatively, look at the Column distribution bar in Power Query, which shows distinct and unique counts."
      ],
      srch: ["pandas isna sum", "SQL count null values", "Excel COUNTBLANK"]
    },
    {
      id: "3.4", title: "List the most frequent values",
      prob: "Frequency lists expose placeholder values (such as -999 or \"unknown\") and spelling variants that min and max will not.",
      fix: "Sort each column's values by how often they occur and read the top 20.",
      py: R`df["column_name"].value_counts(dropna=False).head(20)`,
      sql: R`SELECT column_name, COUNT(*) AS n
FROM table_name
GROUP BY column_name
ORDER BY n DESC
LIMIT 20;`,
      xl: [
        "Select the data and choose **Insert > PivotTable**.",
        "Drag the column into **Rows**, then drag it again into **Values** (it will show Count).",
        "Click a value in the count column and choose **Sort > Sort Largest to Smallest**."
      ],
      srch: ["pandas value_counts", "SQL GROUP BY COUNT order by", "Excel PivotTable count"]
    },
    {
      id: "3.5", title: "Check the minimum and maximum",
      prob: "Impossible or suspicious extremes (negative quantities, dates in 1900) show up immediately in the range.",
      fix: "Check the minimum and maximum of every numeric and date column.",
      py: R`df.describe()
df["amount"].agg(["min", "max"])`,
      sql: R`SELECT MIN(amount) AS min_amount, MAX(amount) AS max_amount
FROM table_name;`,
      note: "These need numeric or date types. If you loaded everything as text in step 2, convert first (step 5.3).",
      xl: [
        "Use `=MIN(B2:B1000)` and `=MAX(B2:B1000)`.",
        "Or click the column's filter arrow and sort ascending, then descending, and read the first row of each."
      ],
      srch: ["pandas describe", "SQL MIN MAX", "Excel MIN MAX"]
    },
    {
      id: "3.6", title: "Check coverage and reconcile totals",
      prob: "Missing months, stores, or regions, and totals that differ from a known figure, point to a truncated or filtered extract.",
      fix: "Confirm every expected category is present, and compare a total with a figure from the source system.",
      py: R`df["month"].value_counts().sort_index()   # any months missing?
df["amount"].sum()                         # compare with the source report`,
      sql: R`SELECT month, COUNT(*) AS n
FROM table_name
GROUP BY month
ORDER BY month;

SELECT SUM(amount) AS total_amount FROM table_name;`,
      xl: [
        "Build a PivotTable with the category (for example month) in Rows and Count in Values. Look for gaps.",
        "Use `=SUM(B2:B1000)` and compare it with the figure in the source report."
      ],
      srch: ["pandas groupby count", "SQL reconcile totals", "Excel PivotTable by month"]
    },
    {
      id: "3.7", title: "Detect hidden whitespace",
      prob: "Values that look identical can differ by a trailing space or an invisible character, which splits groups and breaks joins.",
      fix: "Count the values whose length changes when trimmed.",
      py: R`(df["column_name"].str.len() != df["column_name"].str.strip().str.len()).sum()`,
      sql: R`SELECT COUNT(*) AS values_with_extra_spaces
FROM table_name
WHERE LENGTH(column_name) <> LENGTH(TRIM(column_name));`,
      xl: [
        "In a helper column type `=LEN(A2)<>LEN(TRIM(A2))` and fill it down.",
        "Filter the helper column for TRUE to see the affected rows.",
        "Delete the helper column when you are done."
      ],
      srch: ["pandas str.strip", "SQL TRIM LENGTH", "Excel TRIM LEN"]
    }
  ],
  watch: [
    { what: "Relying only on averages and totals.", why: "A placeholder like -999 in a few rows barely moves an average, so it still looks plausible, and offsetting errors cancel out in totals. Pair every summary with min, max, null count, and the most frequent values." },
    { what: "Fixing problems while you are still profiling.", why: "Early fixes change the data you are still measuring, so your counts stop matching the baseline, and you can fix the wrong thing before you have the full picture. Look first, log what you find (step 4), then fix." }
  ],
  done: [
    "Every column is described: type, nulls, distinct values, range",
    "Top, bottom, and random rows have been inspected",
    "Coverage and at least one total have been checked against the source",
    "A list of oddities exists, ready for step 4"
  ]
},

/* ------------------------------------------------------------ 4 */
{
  title: "Log and prioritize issues",
  notice: "You have found anomalies and need to decide which ones to fix, and in what order.",
  problems: [
    {
      id: "4.1", title: "Keep an issue log",
      prob: "Issues that are not recorded get forgotten, fixed inconsistently, or fixed without anyone knowing why.",
      fix: "For every anomaly, record what you observed, your hypothesis, who can confirm it, and the impact if you are wrong.",
      py: R`issues = pd.DataFrame(columns=["observation", "hypothesis", "who_can_confirm", "impact", "status"])
issues.loc[len(issues)] = ["order_id repeats in 312 rows", "payment retries", "payments team", "high", "open"]
issues.to_csv("issue_log.csv", index=False)`,
      pg: R`CREATE TABLE issue_log (
  id SERIAL PRIMARY KEY,
  observation TEXT,
  hypothesis TEXT,
  who_can_confirm TEXT,
  impact TEXT,
  status TEXT DEFAULT 'open'
);

INSERT INTO issue_log (observation, hypothesis, who_can_confirm, impact)
VALUES ('order_id repeats in 312 rows', 'payment retries', 'payments team', 'high');`,
      my: R`CREATE TABLE issue_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  observation TEXT,
  hypothesis TEXT,
  who_can_confirm TEXT,
  impact TEXT,
  status VARCHAR(30) DEFAULT 'open'
);

INSERT INTO issue_log (observation, hypothesis, who_can_confirm, impact)
VALUES ('order_id repeats in 312 rows', 'payment retries', 'payments team', 'high');`,
      xl: [
        "Add a sheet named **Issue Log** with the headers Observation, Hypothesis, Who can confirm, Impact, Status.",
        "Click inside the headers and press `Ctrl+T` to make it a table.",
        "Select the Impact column and choose **Data > Data Validation > List**. Enter `High,Medium,Low`.",
        "Repeat for Status with `Open,Fix,Send back to source,Keep with note,Exclude`."
      ],
      srch: ["data issue log template", "pandas DataFrame append row", "Excel data validation list"]
    },
    {
      id: "4.2", title: "Confirm unusual values with the data owner before changing them",
      prob: "Unusual is not the same as wrong. A negative amount may be a refund, and a test account may be real in a staging system. Removing them removes real information.",
      fix: "Pull a small sample of the unusual rows and ask the data owner what they mean.",
      py: R`df[df["amount"] < 0].head(20)`,
      sql: R`SELECT *
FROM data_work
WHERE amount < 0
LIMIT 20;`,
      xl: [
        "Click the column's filter arrow and choose **Number Filters > Less Than**, then enter `0`.",
        "Copy the visible rows to a new sheet and send it to the owner with your question."
      ],
      srch: ["pandas filter rows", "SQL WHERE LIMIT", "Excel filter and copy visible rows"]
    },
    {
      id: "4.3", title: "Rank every issue by impact before fixing anything", req: true,
      prob: "Problems appear in discovery order, not importance order. Without ranking you can spend hours on an issue that affects 0.1% of rows.",
      fix: "Count how many rows each issue affects and judge whether it could change your answer. Sort the log by impact, then by rows affected, and fix from the top.",
      py: R`affected = df["column_name"].isna().sum()
print(affected, f"{affected / len(df):.1%} of rows")`,
      pg: R`SELECT COUNT(*) FILTER (WHERE column_name IS NULL) * 100.0 / COUNT(*) AS pct_affected
FROM table_name;`,
      my: R`SELECT SUM(column_name IS NULL) * 100.0 / COUNT(*) AS pct_affected
FROM table_name;`,
      xl: [
        "Share of blanks: `=COUNTBLANK(B2:B1000)/ROWS(B2:B1000)`, formatted as a percentage.",
        "Add the result to a Rows affected column in your Issue Log.",
        "Sort the log by Impact, then by Rows affected, and work from the top."
      ],
      srch: ["pandas isna mean", "SQL percentage of nulls", "Excel COUNTBLANK percentage"]
    },
    {
      id: "4.4", title: "Decide a route for each issue",
      prob: "Not every problem is yours to solve, and not every problem should be solved.",
      fix: "Choose one: fix it yourself, send it back to the source, keep it with a note, or exclude the affected data. Record the choice in the status column.",
      py: R`issues.loc[0, "status"] = "send back to source"
issues.to_csv("issue_log.csv", index=False)`,
      sql: R`UPDATE issue_log
SET status = 'send back to source'
WHERE id = 1;`,
      xl: [
        "In the Status column, pick the route from the dropdown you created in 4.1.",
        "Filter the Issue Log by Status to see what you still need to fix and what to send to the owner."
      ],
      srch: ["pandas loc set value", "SQL UPDATE WHERE", "Excel filter table"]
    }
  ],
  watch: [
    { what: "Deleting something you do not understand yet.", why: "An unexplained value is often legitimate, such as a refund, a test account, or a system user. Once it is deleted it is hard to notice, and harder to recover." },
    { what: "Fixing issues in the order you found them.", why: "Discovery order is not impact order. Rank first so the effort goes to the problems that change your answer." }
  ],
  done: [
    "Every issue is in the log with a hypothesis and an owner",
    "The log is ranked by impact",
    "Every issue has a route: fix, send back, keep with a note, or exclude"
  ]
},

/* ------------------------------------------------------------ 5 */
{
  title: "Fix structure",
  notice: "Headers, totals, or merged cells are mixed in with the data, or numbers are stored as text.",
  problems: [
    {
      id: "5.1", title: "Remove header, note, and total rows embedded in the data",
      prob: "Exports often contain title rows, repeated headers, subtotal rows, and footers. If they stay, they are counted as records and inflate totals.",
      fix: "Skip the top rows on load, and filter out total and blank rows.",
      py: R`df = pd.read_csv("data.csv", dtype=str, skiprows=2)   # skip 2 title rows
df = df[df["column_name"] != "Total"]                    # drop total rows
df = df.dropna(how="all")                                # drop fully empty rows`,
      sql: R`SELECT *
FROM table_name
WHERE column_name <> 'Total'
  AND column_name IS NOT NULL;`,
      xl: [
        "Click the column's filter arrow and tick only the rows labelled Total, notes, or repeated headers.",
        "Select the visible rows, right-click, and choose **Delete Row**.",
        "Clear the filter.",
        "For blank rows, select a key column, press `Ctrl+G > Special > Blanks`, then choose **Home > Delete > Delete Sheet Rows**. Only do this on a column that is never legitimately blank."
      ],
      srch: ["pandas read_csv skiprows", "pandas dropna how all", "Excel delete filtered rows"]
    },
    {
      id: "5.2", title: "Standardize column names",
      prob: "Spaces, capitals, and punctuation in column names make code error-prone and queries hard to write.",
      fix: "Use lowercase names with underscores, a single header row, and no merged header cells.",
      py: R`df.columns = (df.columns.str.strip()
                         .str.lower()
                         .str.replace(r"[^0-9a-z]+", "_", regex=True))`,
      pg: R`SELECT "Order ID" AS order_id,
       "Order Date" AS order_date
FROM table_name;`,
      my: R`SELECT `+"`Order ID`"+R` AS order_id,
       `+"`Order Date`"+R` AS order_date
FROM table_name;`,
      xl: [
        "Unmerge any merged header cells (**Home > Merge & Center**) so there is one header row.",
        "Rename each header to lowercase with underscores, for example `order_date`.",
        "Make sure each header is unique."
      ],
      srch: ["pandas clean column names", "SQL column alias AS", "snake_case naming"]
    },
    {
      id: "5.3", title: "Convert text to numeric and date types, and count the failures",
      prob: "Values loaded as text cannot be summed, sorted, or compared correctly. Conversion functions also silently turn anything they cannot parse (\"1,200\", \"12 kg\") into null.",
      fix: "Find the values that will not convert, decide what to do with them, then convert and confirm how many were lost.",
      py: R`before = df["amount"].isna().sum()
df["amount"] = pd.to_numeric(df["amount"], errors="coerce")
failed = df["amount"].isna().sum() - before
print(failed, "values failed to convert")`,
      pg: R`-- 1) find values that are not plain numbers
SELECT amount FROM table_name
WHERE amount !~ '^-?[0-9]+(\.[0-9]+)?$';

-- 2) convert once those are handled
SELECT CAST(amount AS numeric(12,2)) AS amount_num FROM table_name;`,
      my: R`-- 1) find values that are not plain numbers
SELECT amount FROM table_name
WHERE amount NOT REGEXP '^-?[0-9]+(\\.[0-9]+)?$';

-- 2) convert once those are handled
SELECT CAST(amount AS DECIMAL(12,2)) AS amount_num FROM table_name;`,
      xl: [
        "In a helper column type `=ISERROR(VALUE(A2))` and fill it down. TRUE marks values that will not convert.",
        "Filter for TRUE, fix or note those rows, then clear the filter.",
        "Select the column and choose **Data > Text to Columns > Finish** to convert the rest to numbers, or use `=VALUE(A2)` in a helper column.",
        "Delete the helper column."
      ],
      srch: ["pandas to_numeric errors coerce", "SQL CAST regex numeric check", "Excel VALUE ISERROR"]
    },
    {
      id: "5.4", title: "Split cells that hold several values",
      prob: "A cell like \"red, blue\" holds two values, so you cannot count or filter on either one.",
      fix: "Split the cell into separate rows (best for analysis) or separate columns.",
      py: R`df["tags"] = df["tags"].str.split(",")
df = df.explode("tags")
df["tags"] = df["tags"].str.strip()`,
      pg: R`SELECT id, TRIM(unnest(string_to_array(tags, ','))) AS tag
FROM table_name;`,
      my: R`SELECT t.id, TRIM(j.tag) AS tag
FROM table_name t
JOIN JSON_TABLE(
  CONCAT('["', REPLACE(t.tags, ',', '","'), '"]'),
  '$[*]' COLUMNS (tag VARCHAR(100) PATH '$')
) j;`,
      mynote: "MySQL has no string_to_array. This is the closest option (MySQL 8+). It assumes the values contain no double quotes.",
      xl: [
        "For columns: select the cell range and choose **Data > Text to Columns > Delimited**, tick **Comma**, and finish.",
        "For rows: select the range, choose **Data > From Table/Range**, then in Power Query choose **Split Column > By Delimiter > Advanced > Split into Rows**.",
        "In Microsoft 365 you can also use `=TEXTSPLIT(A2, \",\")`."
      ],
      srch: ["pandas explode", "PostgreSQL unnest string_to_array", "Excel split cell into rows"]
    },
    {
      id: "5.5", title: "Unpivot columns that are really values",
      prob: "A table with one column per month (jan, feb, mar) is hard to filter, chart, or join, because the month is a column name instead of a value.",
      fix: "Reshape from wide to long so that each row is one id and month.",
      py: R`df_long = df.melt(id_vars=["id"], var_name="month", value_name="sales")`,
      sql: R`SELECT id, 'jan' AS month, jan AS sales FROM table_name
UNION ALL
SELECT id, 'feb', feb FROM table_name
UNION ALL
SELECT id, 'mar', mar FROM table_name;`,
      xl: [
        "Select the data and choose **Data > From Table/Range**.",
        "In Power Query, select the ID column (or columns you want to keep as they are).",
        "Right-click one of the selected headers and choose **Unpivot Other Columns**.",
        "Rename the new Attribute and Value columns, then click **Close & Load**."
      ],
      srch: ["pandas melt", "SQL unpivot UNION ALL", "Excel unpivot columns Power Query"]
    },
    {
      id: "5.6", title: "Information stored as formatting",
      prob: "A highlighted row that means \"reviewed\", or one merged cell that labels several rows. Formatting does not survive loading into Python or SQL, so the information is lost.",
      fix: "Add an explicit column that holds the meaning, and unmerge cells so that the label is repeated on every row.",
      py: R`df["category"] = df["category"].ffill()   # after loading: repeat the merged label down each row`,
      sql: R`-- Formatting never reaches a database.
-- Fix merged cells and color coding in Excel before you load the data.`,
      xl: [
        "Merged labels: select the merged range and click **Merge & Center** to unmerge.",
        "Select the range, press `Ctrl+G > Special > Blanks`, type `=`, press the up arrow, then press `Ctrl+Enter` to fill the label down.",
        "Colors: click the filter arrow, choose **Filter by Color**, and type the meaning (for example `reviewed`) into a new column for the visible rows.",
        "Remove the colors after the new column is filled."
      ],
      srch: ["pandas ffill", "Excel unmerge fill down", "Excel filter by color"]
    }
  ],
  watch: [
    { what: "Converting to numbers or dates without counting the failures.", why: "Functions like errors=\"coerce\" silently turn unparseable values into nulls. You lose data and nothing tells you. Count the nulls before and after." },
    { what: "Leaving merged cells in place.", why: "Only the top-left cell of a merged range holds the value. When the data is loaded, every other row in that range arrives empty." },
    { what: "Splitting a multi-value cell without updating the grain.", why: "After splitting, one record becomes several rows, so totals summed at the old grain are overcounted. Update the grain sentence from step 1." }
  ],
  done: [
    "One header row, with consistent column names",
    "No title, total, or empty rows inside the data",
    "Types are correct and conversion failures are counted",
    "Each cell holds one value, and meaning is stored in columns, not formatting"
  ]
},

/* ------------------------------------------------------------ 6 */
{
  title: "Standardize values",
  notice: "Grouping or counting returns odd results, such as two groups that are really the same category.",
  problems: [
    {
      id: "6.1", title: "Placeholder values stored as real data",
      prob: "The file uses \"N/A\", \"-\", or -999 where a value is missing. Counts, averages, and joins treat these as real values.",
      fix: "Convert each placeholder to a true null. Do this before you count missing values in step 8.",
      py: R`df["column_name"] = df["column_name"].replace(["N/A", "-", "unknown"], pd.NA)
df["number_column"] = df["number_column"].replace(-999, pd.NA)`,
      sql: R`SELECT NULLIF(NULLIF(TRIM(column_name), 'N/A'), '-') AS column_clean,
       NULLIF(number_column, -999)                  AS number_clean
FROM table_name;`,
      xl: [
        "Select the column.",
        "Press `Ctrl+H` to open Find and Replace.",
        "Type the placeholder (for example `N/A`) in **Find what** and leave **Replace with** empty.",
        "Click **Options** and tick **Match entire cell contents**, so you do not alter parts of other words.",
        "Click **Replace All**, then repeat for each placeholder."
      ],
      srch: ["pandas replace with NaN", "SQL NULLIF example", "Excel replace with blank"]
    },
    {
      id: "6.2", title: "Leading, trailing, and hidden whitespace",
      prob: "\"Seattle\" and \"Seattle \" are different strings, so they split into separate groups and fail to match in joins. Text copied from web pages and PDFs can also contain a non-breaking space (character 160), which standard trimming does not remove.",
      fix: "Replace the non-breaking space with a normal space, collapse repeated spaces, then trim.",
      py: R`df["column_clean"] = (
    df["column_name"].astype("string")
      .str.replace("\u00a0", " ", regex=False)   # non-breaking space
      .str.replace(r"\s+", " ", regex=True)      # collapse repeated spaces and tabs
      .str.strip()
)`,
      pg: R`SELECT BTRIM(REGEXP_REPLACE(REPLACE(column_name, CHR(160), ' '), '\s+', ' ', 'g')) AS column_clean
FROM table_name;`,
      my: R`SELECT TRIM(REGEXP_REPLACE(REPLACE(column_name, CONVERT(UNHEX('C2A0') USING utf8mb4), ' '), '\\s+', ' ')) AS column_clean
FROM table_name;`,
      xl: [
        "Add an empty helper column next to your data.",
        "In its first cell type `=TRIM(CLEAN(SUBSTITUTE(A2,CHAR(160),\" \")))`, changing `A2` to your first cell.",
        "Double-click the small square at the cell's corner to fill the formula down.",
        "Copy the helper column, then right-click the original column and choose **Paste Special > Values**.",
        "Delete the helper column."
      ],
      srch: ["pandas str.strip", "SQL TRIM REGEXP_REPLACE", "Excel TRIM CHAR(160)"]
    },
    {
      id: "6.3", title: "Inconsistent spellings of the same category",
      prob: "\"NY\", \"N.Y.\", and \"New York\" all mean the same place but form three separate groups.",
      fix: "Lowercase and trim for matching, then map each variant to one standard value. Keep the original column.",
      py: R`mapping = {"ny": "New York", "n.y.": "New York"}
key = df["column_name"].str.strip().str.lower()
df["column_clean"] = key.map(mapping).fillna(df["column_name"])
print(df.loc[~key.isin(mapping), "column_name"].value_counts().head(20))   # still unmapped`,
      sql: R`SELECT CASE
         WHEN LOWER(TRIM(column_name)) IN ('ny', 'n.y.', 'new york') THEN 'New York'
         ELSE column_name
       END AS column_clean
FROM table_name;`,
      note: "For long lists, put the variants in a lookup table and LEFT JOIN to it instead of writing a long CASE.",
      xl: [
        "On a new sheet, make a two-column list: the messy spelling on the left, the standard value on the right.",
        "On your data sheet, add a helper column.",
        "Type `=XLOOKUP(LOWER(TRIM(A2)), Lookup!A:A, Lookup!B:B, A2)`. In older Excel versions use `VLOOKUP` instead.",
        "Fill the formula down, then paste the results over the original as values.",
        "Filter for rows that did not change and add any new spellings you find to the list."
      ],
      srch: ["pandas map dictionary", "SQL CASE WHEN", "Excel XLOOKUP"]
    },
    {
      id: "6.4", title: "Mixed date formats and time zones",
      prob: "Dates may be stored as text, written in several formats (03/04 versus 2024-03-04), or recorded in different time zones. This breaks sorting, grouping by day, and comparisons.",
      fix: "Convert to real date types, count the values that fail, and convert everything to one time zone.",
      py: R`df["date_column"] = pd.to_datetime(df["date_column"], errors="coerce", utc=True)
print(df["date_column"].isna().sum(), "values failed to convert")
df["date_local"] = df["date_column"].dt.tz_convert("America/Los_Angeles")`,
      pg: R`SELECT CAST(date_column AS date) AS date_clean,
       timestamp_column AT TIME ZONE 'UTC' AT TIME ZONE 'America/Los_Angeles' AS local_time
FROM table_name;`,
      my: R`SELECT STR_TO_DATE(date_column, '%m/%d/%Y') AS date_clean,
       CONVERT_TZ(timestamp_column, 'UTC', 'America/Los_Angeles') AS local_time
FROM table_name;`,
      mynote: "Named time zones in CONVERT_TZ require MySQL's time zone tables to be loaded. If they are not, use an offset such as '-08:00' (it ignores daylight saving).",
      xl: [
        "Select the date column.",
        "Go to **Data > Text to Columns** and click **Next** twice.",
        "Under **Column data format** choose **Date**, pick the order your dates use (for example MDY), and click **Finish**.",
        "Cells that are still left-aligned did not convert. Fix those individually.",
        "To shift a time zone, use `=A2-TIME(8,0,0)` to subtract 8 hours. This ignores daylight saving."
      ],
      srch: ["pandas to_datetime errors coerce", "SQL convert time zone", "Excel text to columns date"]
    },
    {
      id: "6.5", title: "Mixed units or currencies",
      prob: "Amounts in different currencies, or distances in miles and kilometers, cannot be added or compared until they share one unit.",
      fix: "Convert to one unit using a documented rate or factor, and put the unit in the column name (for example amount_usd).",
      py: R`rates = {"USD": 1.0, "EUR": 1.08}   # record where and when the rates came from
df["amount_usd"] = df["amount"] * df["currency"].map(rates)`,
      sql: R`SELECT t.amount * r.rate_to_usd AS amount_usd
FROM table_name t
JOIN fx_rates r ON r.currency = t.currency;`,
      xl: [
        "On a new sheet named **Rates**, list each currency in column A and its rate in column B.",
        "On your data sheet, add a helper column with `=B2*XLOOKUP(C2, Rates!A:A, Rates!B:B)`, where B is the amount and C is the currency.",
        "Fill down, then paste as values and name the column with the unit, for example `amount_usd`."
      ],
      srch: ["pandas map column values", "SQL join lookup table", "Excel XLOOKUP exchange rate"]
    }
  ],
  watch: [
    { what: "Trimming without handling character 160.", why: "Standard trim functions only remove the normal space. Values that look clean still fail to match, and you will not see why." },
    { what: "Standardizing a join key on only one side.", why: "Matches fail without any error, and rows appear as orphans in step 9 that are really just formatting differences." },
    { what: "Overwriting the original column.", why: "You lose the ability to check each change. Keep the original beside the cleaned column." },
    { what: "Mapping variants by guesswork.", why: "Merging two categories that are actually different understates both. Use a mapping list that someone can review." }
  ],
  done: [
    "Placeholders and sentinel numbers are true nulls",
    "Grouping a text column returns one row per real category",
    "Dates are real date types in one documented time zone",
    "Original columns and the mapping list are still saved"
  ]
},

/* ------------------------------------------------------------ 7 */
{
  title: "Remove duplicates",
  notice: "Row counts look too high, or the same record appears more than once.",
  problems: [
    {
      id: "7.1", title: "Detect exact duplicate rows",
      prob: "Repeated rows inflate counts and totals.",
      fix: "Count rows that are identical across all columns, and look at them before removing anything.",
      py: R`df.duplicated().sum()
df[df.duplicated(keep=False)]   # show every copy`,
      sql: R`SELECT col1, col2, col3, COUNT(*) AS n
FROM table_name
GROUP BY col1, col2, col3
HAVING COUNT(*) > 1;`,
      xl: [
        "For one column: select it and choose **Home > Conditional Formatting > Highlight Cells Rules > Duplicate Values**.",
        "For whole rows: add a helper column with `=A2&\"|\"&B2&\"|\"&C2`, then use `=COUNTIF(D:D, D2)` in another helper.",
        "Filter for counts above 1."
      ],
      srch: ["pandas duplicated", "SQL find duplicate rows", "Excel highlight duplicates"]
    },
    {
      id: "7.2", title: "Detect duplicates on the key",
      prob: "Rows that share an ID but differ in other columns are not exact duplicates, but they break the one-row-per-record grain from step 1.",
      fix: "Find keys that appear more than once and list all of their rows.",
      py: R`dups = df[df.duplicated("order_id", keep=False)].sort_values("order_id")
len(dups)`,
      sql: R`SELECT order_id, COUNT(*) AS n
FROM table_name
GROUP BY order_id
HAVING COUNT(*) > 1
ORDER BY n DESC;`,
      xl: [
        "Add a helper column with `=COUNTIF($A$2:$A$1000, A2)`.",
        "Filter the helper column for values greater than 1.",
        "Sort by the ID column to see each group together."
      ],
      srch: ["pandas duplicated subset", "SQL HAVING COUNT > 1", "Excel COUNTIF duplicates"]
    },
    {
      id: "7.3", title: "Find out why the duplicates exist",
      prob: "Rows sharing a key can be corrections, system retries, or distinct events. The right action is different for each, and deleting blindly can remove the correct row.",
      fix: "For each duplicated key, check which columns differ between its rows.",
      py: R`differs = dups.groupby("order_id").nunique()
(differs > 1).sum()   # per column: how many keys have differing values`,
      sql: R`SELECT order_id,
       COUNT(DISTINCT status) AS distinct_status,
       COUNT(DISTINCT amount) AS distinct_amount
FROM table_name
GROUP BY order_id
HAVING COUNT(*) > 1;`,
      xl: [
        "Sort the data by the key column and then by a timestamp.",
        "Compare the duplicate rows side by side and note which columns differ.",
        "Record the likely cause in your Issue Log, and confirm it with the data owner."
      ],
      srch: ["pandas groupby nunique", "SQL COUNT DISTINCT HAVING", "why duplicate records occur"]
    },
    {
      id: "7.4", title: "Keep one row per key using an explicit rule",
      prob: "When duplicates conflict, which row survives changes the values you report.",
      fix: "Choose a rule (usually the most recent row) and apply it deliberately. Work on a copy.",
      py: R`df = (df.sort_values("updated_at")
        .drop_duplicates(subset="order_id", keep="last"))`,
      sql: R`SELECT *
FROM (
  SELECT t.*,
         ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC) AS rn
  FROM table_name t
) ranked
WHERE rn = 1;`,
      note: "Window functions need PostgreSQL or MySQL 8+.",
      xl: [
        "Work on a copy of the sheet.",
        "Sort by the timestamp column from newest to oldest, so the row to keep comes first.",
        "Select the data and choose **Data > Remove Duplicates**. Tick only the key column.",
        "Excel keeps the first row it finds for each key and deletes the rest."
      ],
      srch: ["pandas drop_duplicates keep last", "SQL ROW_NUMBER PARTITION BY dedupe", "Excel Remove Duplicates"]
    },
    {
      id: "7.5", title: "Find near-duplicates (after step 6)",
      prob: "\"Jon Smith\" and \"john smith.\" are the same person but are not exact matches.",
      fix: "Build a normalized matching key by lowercasing and removing punctuation and spaces, then look for repeats on that key.",
      py: R`df["name_key"] = df["name"].str.lower().str.replace(r"[^a-z0-9]", "", regex=True)
df[df.duplicated("name_key", keep=False)].sort_values("name_key")`,
      pg: R`SELECT LOWER(REGEXP_REPLACE(name, '[^A-Za-z0-9]', '', 'g')) AS name_key, COUNT(*) AS n
FROM table_name
GROUP BY 1
HAVING COUNT(*) > 1;`,
      my: R`SELECT LOWER(REGEXP_REPLACE(name, '[^A-Za-z0-9]', '')) AS name_key, COUNT(*) AS n
FROM table_name
GROUP BY name_key
HAVING COUNT(*) > 1;`,
      xl: [
        "Add a helper column with `=LOWER(SUBSTITUTE(SUBSTITUTE(A2,\" \",\"\"),\".\",\"\"))`.",
        "Add a second helper with `=COUNTIF(B:B, B2)` and filter for values above 1.",
        "Review the matches manually before merging anything."
      ],
      srch: ["pandas fuzzy duplicates", "SQL normalize string match", "Excel find near duplicates"]
    }
  ],
  watch: [
    { what: "Deleting legitimate repeats.", why: "Two identical purchases on the same day are two events. Removing one understates volume and revenue." },
    { what: "Using Remove Duplicates on your only copy of the data.", why: "It deletes rows permanently, and after saving there is no undo. Work on a copy." },
    { what: "Letting an arbitrary row survive.", why: "When duplicates disagree, the surviving row decides your numbers. Choose the rule on purpose and write it down." }
  ],
  done: [
    "Each record appears once at the grain you defined",
    "You know why the duplicates existed",
    "The survivor rule and the number of rows removed are logged"
  ]
},

/* ------------------------------------------------------------ 8 */
{
  title: "Handle missing and invalid values",
  notice: "Blank cells, extreme values, or impossible values are skewing your results.",
  problems: [
    {
      id: "8.1", title: "Determine why values are missing",
      prob: "A value can be missing because it does not apply, because it was never collected, or because of a pipeline error. Each case needs a different treatment, and missingness that clusters in one source or period is a warning sign.",
      fix: "Measure the share of nulls by group before choosing a treatment.",
      py: R`df.groupby("source")["column_name"].apply(lambda s: s.isna().mean())`,
      sql: R`SELECT source,
       COUNT(*) AS n_rows,
       SUM(CASE WHEN column_name IS NULL THEN 1 ELSE 0 END) * 100.0 / COUNT(*) AS pct_missing
FROM table_name
GROUP BY source;`,
      xl: [
        "Add a helper column with `=IF(ISBLANK(B2),1,0)`.",
        "Insert a PivotTable with the group (for example source) in Rows and the helper in Values, set to **Average**.",
        "Groups with a high average have more missing values. Ask the data owner about them."
      ],
      srch: ["pandas isna mean groupby", "SQL percentage null by group", "missing data types MCAR MAR MNAR"]
    },
    {
      id: "8.2", title: "Choose a treatment: delete, fill, flag, or leave",
      prob: "Each choice changes the result. Deleting rows reduces sample size, and filling invents values.",
      fix: "Flag first so the original gap stays visible, then choose one treatment per column and record it.",
      py: R`df["col_was_missing"] = df["col"].isna()          # flag first
df = df.dropna(subset=["key_column"])                 # delete rows missing a required field
df["col"] = df["col"].fillna(0)                       # fill with a constant
df["num"] = df["num"].fillna(df["num"].median())      # or fill with the median`,
      sql: R`SELECT COALESCE(col, 0) AS col_filled,
       CASE WHEN col IS NULL THEN 1 ELSE 0 END AS col_was_missing
FROM table_name
WHERE key_column IS NOT NULL;`,
      xl: [
        "Flag: add a helper column with `=IF(ISBLANK(B2),1,0)`.",
        "Fill: add another helper with `=IF(ISBLANK(B2),0,B2)`, or use `MEDIAN(B:B)` instead of 0.",
        "Delete: filter the key column for blanks, select the visible rows, and choose **Delete Row**.",
        "Paste the filled column as values over the original only after you have kept the flag column."
      ],
      srch: ["pandas fillna dropna", "SQL COALESCE", "Excel IF ISBLANK"]
    },
    {
      id: "8.3", title: "Detect impossible values with rule checks",
      prob: "Some values break basic logic: negative ages, an end date before the start date, or a total that does not equal the sum of its parts.",
      fix: "Write each rule as a filter and count the rows that violate it.",
      py: R`df[df["age"] < 0]
df[df["end_date"] < df["start_date"]]`,
      sql: R`SELECT *
FROM table_name
WHERE age < 0
   OR end_date < start_date;`,
      xl: [
        "Add a helper column with `=IF(OR(B2<0, D2<C2),\"check\",\"\")`, adjusting the cells to your columns.",
        "Filter the helper column for \"check\" to see the violations.",
        "Log them in the Issue Log before deciding what to do."
      ],
      srch: ["pandas boolean filter", "SQL WHERE OR condition", "Excel IF OR formula"]
    },
    {
      id: "8.4", title: "Investigate outliers before removing them",
      prob: "Extreme values may be errors, or they may be real, such as refunds and very large customers. Removing real values biases results.",
      fix: "Flag values outside 1.5 times the interquartile range (IQR), investigate the flagged rows, and decide after that.",
      py: R`q1, q3 = df["amount"].quantile([0.25, 0.75])
iqr = q3 - q1
df["is_outlier"] = (df["amount"] < q1 - 1.5 * iqr) | (df["amount"] > q3 + 1.5 * iqr)
df["is_outlier"].sum()`,
      pg: R`WITH q AS (
  SELECT percentile_cont(0.25) WITHIN GROUP (ORDER BY amount) AS q1,
         percentile_cont(0.75) WITHIN GROUP (ORDER BY amount) AS q3
  FROM table_name
)
SELECT t.*,
       (t.amount < q.q1 - 1.5 * (q.q3 - q.q1)
        OR t.amount > q.q3 + 1.5 * (q.q3 - q.q1)) AS is_outlier
FROM table_name t, q;`,
      my: R`-- approximate quartile boundaries
WITH ranked AS (
  SELECT amount, NTILE(4) OVER (ORDER BY amount) AS quartile
  FROM table_name
)
SELECT MAX(CASE WHEN quartile = 1 THEN amount END) AS q1,
       MAX(CASE WHEN quartile = 3 THEN amount END) AS q3
FROM ranked;
-- then apply the same rule: below q1 - 1.5*(q3-q1) or above q3 + 1.5*(q3-q1)`,
      mynote: "MySQL has no percentile_cont. This gives approximate quartiles, which is close enough for flagging.",
      xl: [
        "In two cells compute `=QUARTILE.INC(B2:B1000,1)` and `=QUARTILE.INC(B2:B1000,3)`. Call them Q1 and Q3.",
        "In a helper column type `=IF(OR(B2<Q1-1.5*(Q3-Q1), B2>Q3+1.5*(Q3-Q1)),\"outlier\",\"\")`, using absolute references (`$`) for Q1 and Q3.",
        "Filter for \"outlier\", review the rows, and ask the owner about anything unclear."
      ],
      srch: ["pandas quantile IQR outlier", "PostgreSQL percentile_cont", "Excel QUARTILE outlier"]
    }
  ],
  watch: [
    { what: "Filling blanks with the average.", why: "It shrinks the natural variation in the data and weakens relationships between columns, while the filled values look just like observed ones. Flag everything you fill." },
    { what: "Removing outliers automatically.", why: "Real extremes such as refunds, bulk orders, or peak-day traffic are often the most important rows." },
    { what: "Treating every blank the same.", why: "A blank that means \"not applicable\" and a blank that means \"not recorded\" need different handling. Using 0 for both changes the meaning." }
  ],
  done: [
    "Every column with missing values has a recorded treatment",
    "Filled values are flagged",
    "Impossible values are listed and resolved",
    "Outliers are flagged and investigated, not silently removed"
  ]
},

/* ------------------------------------------------------------ 9 */
{
  title: "Validate relationships",
  notice: "Totals change after combining tables, or IDs fail to match between tables.",
  problems: [
    {
      id: "9.1", title: "Confirm keys are unique and not null on the \"one\" side",
      prob: "A join on a key that repeats on the lookup side multiplies rows and inflates totals.",
      fix: "Check that each lookup key is unique and never null.",
      py: R`customers["customer_id"].is_unique
customers["customer_id"].isna().sum()`,
      sql: R`SELECT COUNT(*) - COUNT(DISTINCT customer_id) AS duplicate_keys,
       COUNT(*) - COUNT(customer_id)           AS null_keys
FROM customers;`,
      xl: [
        "Duplicates: `=COUNTA(A2:A1000)-ROWS(UNIQUE(A2:A1000))` should return 0.",
        "Blanks: `=COUNTBLANK(A2:A1000)` should return 0."
      ],
      srch: ["pandas is_unique", "SQL check primary key unique", "Excel find duplicates formula"]
    },
    {
      id: "9.2", title: "Find unmatched keys in both directions",
      prob: "Child rows with no parent (orphans) usually mean missing or mistyped IDs. Parents with no children may be fine, or may mean missing data.",
      fix: "Run the anti-join in both directions and compare the counts.",
      py: R`m = orders.merge(customers, on="customer_id", how="outer", indicator=True)
m["_merge"].value_counts()   # both / left_only / right_only`,
      sql: R`-- orders with no matching customer
SELECT o.customer_id
FROM orders o
LEFT JOIN customers c ON c.customer_id = o.customer_id
WHERE c.customer_id IS NULL;

-- customers with no orders
SELECT c.customer_id
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.customer_id IS NULL;`,
      xl: [
        "On the orders sheet add a helper column with `=IFERROR(XLOOKUP(A2, Customers!A:A, Customers!A:A), \"no match\")`.",
        "Filter for \"no match\".",
        "Repeat on the customers sheet looking up the order IDs, to check the other direction."
      ],
      srch: ["pandas merge indicator", "SQL anti join LEFT JOIN IS NULL", "Excel XLOOKUP not found"]
    },
    {
      id: "9.3", title: "Compare row counts before and after every join",
      prob: "A join that silently adds or drops rows changes your totals without any warning.",
      fix: "Record the row count before the join and check that it is unchanged afterwards (for a left join on a unique key).",
      py: R`before = len(orders)
merged = orders.merge(customers, on="customer_id", how="left", validate="many_to_one")
assert len(merged) == before, "join changed the row count"`,
      sql: R`SELECT COUNT(*) FROM orders;

SELECT COUNT(*)
FROM orders o
LEFT JOIN customers c ON c.customer_id = o.customer_id;
-- the two counts should match`,
      xl: [
        "XLOOKUP and VLOOKUP never add rows, but they return only the first match. Run the key check in 9.1 first.",
        "With Power Query, choose **Home > Merge Queries** and compare the row count at the bottom of the editor before and after.",
        "If the count grew, the lookup table has duplicate keys."
      ],
      srch: ["pandas merge validate", "SQL join row count check", "Excel Power Query merge queries"]
    },
    {
      id: "9.4", title: "Fix joins that multiply rows",
      prob: "Duplicate keys on the lookup side, or a many-to-many relationship, make each matching row repeat.",
      fix: "Remove duplicates from the lookup table, or aggregate to one row per key before joining.",
      py: R`customers = customers.drop_duplicates("customer_id")

orders_agg = orders.groupby("customer_id", as_index=False)["amount"].sum()`,
      sql: R`SELECT customer_id, SUM(amount) AS total_amount
FROM orders
GROUP BY customer_id;
-- join this result instead of the raw orders table`,
      xl: [
        "Lookup table: on a copy, choose **Data > Remove Duplicates** and tick only the key column.",
        "Aggregation: build a PivotTable with the key in Rows and the amount in Values (Sum), then look up from that table."
      ],
      srch: ["pandas groupby sum", "SQL aggregate before join", "many-to-many join problem"]
    },
    {
      id: "9.5", title: "Match key formats on both sides",
      prob: "The same ID can be written with different spacing, case, or leading zeros, so it will not match even though it is the same key.",
      fix: "Apply identical cleaning to the key on both sides before joining.",
      py: R`for d in (orders, customers):
    d["customer_id"] = d["customer_id"].str.strip().str.upper().str.zfill(6)`,
      sql: R`SELECT *
FROM orders o
JOIN customers c
  ON UPPER(TRIM(o.customer_id)) = UPPER(TRIM(c.customer_id));`,
      note: "Better still, clean the key in step 6 and join on the cleaned column. Padding zeros: LPAD(customer_id, 6, '0') works in both databases.",
      xl: [
        "Add a helper column on each sheet with `=UPPER(TRIM(A2))`.",
        "For zero-padded IDs use `=TEXT(A2,\"000000\")` if the ID is a number, or `=RIGHT(\"000000\"&A2,6)` if it is text.",
        "Look up on the helper columns."
      ],
      srch: ["pandas str.zfill", "SQL LPAD UPPER TRIM", "Excel TEXT leading zeros"]
    }
  ],
  watch: [
    { what: "Many-to-many joins.", why: "Each matching row on one side repeats for every match on the other side, so totals are multiplied and nothing errors." },
    { what: "Using an inner join and not checking what was dropped.", why: "Unmatched rows disappear quietly, which can hide orphans and shrink your counts." },
    { what: "Joining on a key that was cleaned differently on each side.", why: "Rows fail to match for formatting reasons, and look like real data gaps." }
  ],
  done: [
    "Lookup keys are unique and not null",
    "Unmatched keys are explained in both directions",
    "Every join keeps the row count you expect",
    "Keys use the same format on both sides"
  ]
},

/* ------------------------------------------------------------ 10 */
{
  title: "Verify and document",
  notice: "You believe the cleaning is finished, or the data will arrive again.",
  problems: [
    {
      id: "10.1", title: "Re-run the profile on the cleaned data", req: true,
      prob: "Without a before-and-after comparison you cannot show that cleaning changed only what you intended.",
      fix: "Repeat the step 3 checks on the cleaned data and compare them with the raw baseline.",
      py: R`pd.DataFrame({
    "raw_nulls": raw_df.isna().sum(),
    "clean_nulls": df.isna().sum(),
    "raw_distinct": raw_df.nunique(),
    "clean_distinct": df.nunique(),
})
print(len(raw_df), "->", len(df), "rows")`,
      sql: R`SELECT 'raw' AS version, COUNT(*) AS n_rows, COUNT(column_name) AS non_null, COUNT(DISTINCT column_name) AS distinct_values
FROM data_raw
UNION ALL
SELECT 'clean', COUNT(*), COUNT(column_name), COUNT(DISTINCT column_name)
FROM data_work;`,
      xl: [
        "Open the original and cleaned versions side by side.",
        "Repeat step 3: row counts, `=COUNTBLANK(...)`, distinct counts, and `=MIN(...)` / `=MAX(...)` for the key columns.",
        "Put the raw and cleaned numbers in two columns on your Checks sheet and explain any difference."
      ],
      srch: ["pandas compare dataframes", "SQL compare two tables counts", "data profiling before and after"]
    },
    {
      id: "10.2", title: "Re-check assumptions and reconcile totals",
      prob: "Cleaning steps can break the conditions your analysis depends on.",
      fix: "Re-test the assumptions and acceptance checks you wrote in step 1, and compare a total with the source.",
      py: R`assert df["order_id"].is_unique
assert abs(df["amount"].sum() - known_total) < 0.01, "total does not match the source"`,
      sql: R`SELECT COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_ids FROM data_work;   -- expect 0
SELECT SUM(amount) AS total_amount FROM data_work;                          -- compare with the source`,
      xl: [
        "Re-use the formulas on your Checks sheet from step 1.",
        "Compare `=SUM(B2:B1000)` with the figure in the source report."
      ],
      srch: ["python assert statement", "SQL data validation queries", "reconciliation checks data"]
    },
    {
      id: "10.3", title: "Make your checks re-runnable",
      prob: "Checks that live in your head, or in one-off cells, will not run the next time the data arrives.",
      fix: "Turn every check into code or a query that fails loudly when something is wrong.",
      py: R`def run_checks(df):
    assert df["order_id"].is_unique, "duplicate order_id"
    assert df["amount"].ge(0).all(), "negative amount"
    assert df["created_at"].notna().all(), "missing created_at"

run_checks(df)`,
      sql: R`SELECT 'duplicate order_id' AS check_name, COUNT(*) AS failures
FROM (SELECT order_id FROM data_work GROUP BY order_id HAVING COUNT(*) > 1) d
UNION ALL
SELECT 'negative amount', COUNT(*) FROM data_work WHERE amount < 0
UNION ALL
SELECT 'missing created_at', COUNT(*) FROM data_work WHERE created_at IS NULL;
-- every failures value should be 0`,
      xl: [
        "On the **Checks** sheet, put the check name in column A and a formula in column B that returns the number of failures (for example `=COUNTIF(Data!C:C,\"<0\")`).",
        "In column C type `=IF(B2=0,\"OK\",\"Problem\")`.",
        "Select column C and add **Home > Conditional Formatting** rules so OK is green and Problem is red.",
        "Next time the data arrives, paste it in and read the Checks sheet."
      ],
      srch: ["python assert data validation", "SQL data quality checks", "Excel data validation checks sheet"]
    },
    {
      id: "10.4", title: "Keep a row-count log",
      prob: "When a count drops, you need to know which step removed the rows and why.",
      fix: "Record the row count after each step, with the reason for any change.",
      py: R`log = [("raw", len(df))]
# after each step:
log.append(("after removing total rows", len(df)))
pd.DataFrame(log, columns=["step", "rows"])`,
      sql: R`CREATE TABLE row_count_log (step VARCHAR(100), row_count INT);

INSERT INTO row_count_log
SELECT 'after dedup', COUNT(*) FROM data_work;`,
      xl: [
        "Add a sheet named **Log** with the headers Step, Rows in, Rows out, Reason.",
        "After each cleaning step, add a row. Use `=ROWS(Data!A:A)-1` for the row count.",
        "Rows in should equal the previous step's Rows out. If it does not, something changed unexpectedly."
      ],
      srch: ["data lineage row counts", "pandas len DataFrame", "SQL INSERT INTO SELECT"]
    },
    {
      id: "10.5", title: "Write a short cleaning note",
      prob: "A month from now you will not remember why you made each decision, and nobody else will know.",
      fix: "Write down what changed, what you decided and why, and what is still uncertain.",
      py: R`note = """# Cleaning note
Source: ...
Rows in / out: ...
Changes made: ...
Decisions and why: ...
Open questions: ...
"""
open("cleaning_note.md", "w").write(note)`,
      pg: R`COMMENT ON TABLE data_work IS 'Cleaned from data_raw on 2026-12-17. Removed 312 duplicate order_ids (payment retries). See issue_log.';`,
      my: R`ALTER TABLE data_work COMMENT = 'Cleaned from data_raw on 2026-12-17. Removed 312 duplicate order_ids (payment retries). See issue_log.';`,
      xl: [
        "Add a sheet named **Notes** with these headings: Source, Rows in and out, Changes made, Decisions and why, Open questions.",
        "Fill each in with one to three lines.",
        "Link to the Issue Log and the row-count Log."
      ],
      srch: ["data cleaning documentation template", "PostgreSQL COMMENT ON TABLE", "reproducible data cleaning"]
    },
    {
      id: "10.6", title: "Send root causes back to the data owner",
      prob: "If you only fix problems downstream, the same problems return in the next extract.",
      fix: "Send the issues you marked \"send back to source\", with examples.",
      py: R`issues[issues["status"] == "send back to source"]`,
      sql: R`SELECT * FROM issue_log WHERE status = 'send back to source';`,
      xl: [
        "Filter the Status column of the Issue Log for **Send back to source**.",
        "Copy the visible rows into an email or message to the data owner, with one example row for each."
      ],
      srch: ["data quality feedback loop", "pandas filter by value", "SQL WHERE status"]
    },
    {
      id: "10.7", title: "Know when to stop", req: true,
      prob: "Cleaning has no natural end, and perfect data is not reachable. Without a stopping rule the work keeps expanding.",
      fix: "Stop when the acceptance checks from step 1 pass. Record whatever is still open as caveats on your results.",
      py: R`run_checks(df)                                    # raises an error if a check fails
issues[issues["status"] == "open"]                # remaining issues become caveats`,
      sql: R`-- Run the checks from 10.3. Stop when every failures value is 0.
SELECT * FROM issue_log WHERE status = 'open';    -- remaining issues become caveats`,
      xl: [
        "Open the Checks sheet. If every row shows OK, the acceptance checks pass.",
        "Filter the Issue Log for Open items and write them as caveats beside your results."
      ],
      srch: ["data cleaning good enough", "python assert", "data quality acceptance criteria"]
    }
  ],
  watch: [
    { what: "Documenting only at the end.", why: "By then you have forgotten why you made earlier decisions. Update the issue log and row-count log as you go." },
    { what: "Keeping checks only in your head.", why: "A check that is not written down cannot be repeated, and will be skipped the next time the data arrives." },
    { what: "Chasing perfect data.", why: "Time spent on low-impact issues takes time from the analysis. Stop when the acceptance checks pass." }
  ],
  done: [
    "Before and after profiles are compared",
    "Checks are re-runnable and passing",
    "Row-count log and cleaning note are written",
    "Root causes are sent to the data owner, and remaining issues are listed as caveats"
  ]
}

];
