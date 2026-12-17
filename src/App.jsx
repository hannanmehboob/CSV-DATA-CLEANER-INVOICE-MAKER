import { useMemo, useRef, useState } from "react";
import "./App.css";

const SAMPLE_CSV = `Customer Name,Item,Quantity,Price per Item
Abhishek,Notebook,5,24.5
Hannan,Wireless Mouse,2,1800
Abhishek,Notebook,5,24.5
,Desk Lamp,1,45
Shubham,,4,32
Naveen,Hand Sanitizer 1L,0,12.5
Harsh,Monitor Stand,abc,350
Sumit,Pendrive,3,-15
Himanshu,Charger,2.5,298.99
Shivam,HD Webcam 1080p,1,4999.99`;

const makeId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `row_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number(value) || 0);

function parseCSVLine(line) {
  const cells = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  cells.push(value.trim());
  return cells;
}

function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).filter((line) => line.trim());
  if (lines.length < 2) return [];

  const headers = parseCSVLine(lines[0]).map((header) => header.toLowerCase());
  const findColumn = (names, fallback) => {
    const index = headers.findIndex((header) => names.some((name) => header.includes(name)));
    return index >= 0 ? index : fallback;
  };

  const customerIndex = findColumn(["customer name", "customer"], 0);
  const itemIndex = findColumn(["item", "product", "description"], 1);
  const quantityIndex = findColumn(["quantity", "qty"], 2);
  const priceIndex = findColumn(["price per item", "price", "rate"], 3);

  return lines.slice(1).map((line) => {
    const cells = parseCSVLine(line);
    return {
      id: makeId(),
      customer: cells[customerIndex] ?? "",
      item: cells[itemIndex] ?? "",
      quantity: cells[quantityIndex] ?? "",
      price: cells[priceIndex] ?? "",
    };
  });
}

function duplicateKey(row) {
  return [
    row.customer.trim().toLowerCase(),
    row.item.trim().toLowerCase(),
    String(row.quantity).trim(),
    String(row.price).trim(),
  ].join("|");
}

function validateRows(rows, invoices) {
  const seen = new Set();

  return rows.map((row) => {
    const errors = [];
    const quantity = Number(row.quantity);
    const price = Number(row.price);

    if (!row.customer.trim()) errors.push("Missing customer name");
    if (!row.item.trim()) errors.push("Missing item name");

    if (
      row.quantity === "" ||
      !Number.isFinite(quantity) ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      errors.push("Quantity must be a whole number greater than 0");
    }

    if (row.price === "" || !Number.isFinite(price) || price < 0) {
      errors.push("Price must be 0 or more");
    }

    const key = duplicateKey(row);
    const alreadyInvoiced = invoices.some((invoice) => duplicateKey({
      customer: invoice.customer,
      item: invoice.item,
      quantity: invoice.quantity,
      price: invoice.price,
    }) === key);

    if (alreadyInvoiced) {
      errors.push("Already invoiced (duplicate)");
    } else if (row.customer.trim() && row.item.trim() && seen.has(key)) {
      errors.push("Repeated in current table");
    } else if (row.customer.trim() && row.item.trim()) {
      seen.add(key);
    }

    const valid = errors.length === 0;
    return {
      ...row,
      errors,
      isValid: valid,
      quantityNumber: quantity,
      priceNumber: price,
      finalAmount: valid ? quantity * price : null,
    };
  });
}

function InvoiceDocument({ invoice }) {
  return (
    <div className="invoice-document">
      <div className="invoice-top">
        <div>
          <h2>TAX INVOICE</h2>
          <p className="muted">Office Invoice System</p>
        </div>
        <div className="invoice-meta">
          <p><strong>Invoice #:</strong> {invoice.invoiceNo}</p>
          <p><strong>Date:</strong> {invoice.date}</p>
        </div>
      </div>

      <div className="billed-to">
        <span className="muted small">BILLED TO</span>
        <h3>{invoice.customer}</h3>
      </div>

      <div className="table-wrap">
        <table className="invoice-table">
          <thead>
            <tr>
              <th>Item Description</th>
              <th className="right">Qty</th>
              <th className="right">Price</th>
              <th className="right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{invoice.item}</td>
              <td className="right">{invoice.quantity}</td>
              <td className="right">{money(invoice.price)}</td>
              <td className="right">{money(invoice.finalAmount)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="invoice-total">
        <span>Total Amount</span>
        <strong>{money(invoice.finalAmount)}</strong>
      </div>
      <p className="invoice-thanks">Thank you for your business.</p>
    </div>
  );
}

export default function App() {
  const [rows, setRows] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef(null);

  const validatedRows = useMemo(
    () => validateRows(rows, invoices),
    [rows, invoices]
  );

  const validRows = validatedRows.filter((row) => row.isValid);
  const errorRows = validatedRows.filter((row) => !row.isValid);

  const updateRow = (id, field, value) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const importCSV = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setNotice("Please select a CSV file.");
      event.target.value = "";
      return;
    }

    try {
      const content = await file.text();
      const imported = parseCSV(content);
      if (!imported.length) {
        setNotice("No data rows found. Check your CSV file and header row.");
      } else {
        setRows((current) => [...current, ...imported]);
        setNotice(`${imported.length} row(s) imported successfully.`);
      }
    } catch {
      setNotice("Unable to read this file. Please try another CSV file.");
    }

    event.target.value = "";
  };

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample_orders.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const addRow = () => {
    setRows((current) => [
      ...current,
      { id: makeId(), customer: "", item: "", quantity: "1", price: "0" },
    ]);
  };

  const removeRow = (id) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  const clearTable = () => {
    setRows([]);
    setNotice("Pending table cleared. Created invoices were retained.");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const resetAll = () => {
    setRows([]);
    setInvoices([]);
    setSelectedInvoice(null);
    setNotice("All project data has been reset.");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const createInvoices = () => {
    const ready = validateRows(rows, invoices).filter((row) => row.isValid);
    if (!ready.length) return;

    const today = new Date().toISOString().slice(0, 10);
    const startNumber = invoices.length + 1001;

    const created = ready.map((row, index) => ({
      invoiceNo: `INV-${startNumber + index}`,
      date: today,
      customer: row.customer.trim(),
      item: row.item.trim(),
      quantity: row.quantityNumber,
      price: row.priceNumber,
      finalAmount: row.finalAmount,
    }));

    const createdIds = new Set(ready.map((row) => row.id));
    setInvoices((current) => [...current, ...created]);
    setRows((current) => current.filter((row) => !createdIds.has(row.id)));
    setNotice(`${created.length} invoice(s) created successfully.`);
  };

  const printInvoice = () => {
    if (!selectedInvoice) return;
    window.print();
  };

  return (
    <main className="app-shell">
      <header className="card header-card">
        <div>
          <div className="eyebrow">MCA mini-Project</div>
          <h1>CSV Data Cleaner <span>&</span> Invoice Maker</h1>
          <p className="subtitle">
            Import sales orders, correct mistakes, validate records and create invoices.
          </p>
        </div>
        <button className="btn btn-danger" onClick={resetAll}>Reset All Data</button>
      </header>

      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button>
        </div>
      )}

      <section className="stats-grid" aria-label="Project summary">
        <StatCard title="Total Rows in Table" value={rows.length} />
        <StatCard title="Valid Rows (Ready)" value={validRows.length} tone="success" />
        <StatCard title="Rows with Errors" value={errorRows.length} tone="danger" />
        <StatCard title="Created Invoices" value={invoices.length} />
      </section>

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Manage Sales Data</h2>
            <p className="muted">Import a CSV file or add records manually.</p>
          </div>
        </div>
        <div className="actions-bar">
          <label className="btn btn-primary file-button">
            <span aria-hidden="true">↥</span> Import CSV File
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={importCSV}
              hidden
            />
          </label>
          <button className="btn btn-secondary" onClick={downloadSample}>↓ Download Sample CSV</button>
          <button className="btn btn-secondary" onClick={addRow}>＋ Add Row</button>
          <button className="btn btn-secondary" onClick={clearTable}>Clear Table</button>
          <button className="btn btn-success" onClick={createInvoices} disabled={!validRows.length}>
            Create Invoices ({validRows.length})
          </button>
        </div>
      </section>

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Data Cleaning & Validation</h2>
            <p className="muted">Edit any field directly. Validation updates automatically.</p>
          </div>
          <span className="section-count">{rows.length} records</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Customer Name</th>
                <th>Item</th>
                <th>Quantity</th>
                <th>Price per Item (₹)</th>
                <th>Final Amount</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {validatedRows.length === 0 ? (
                <EmptyRow colSpan={8}>
                  No data in table. Import a CSV file or click Add Row to begin.
                </EmptyRow>
              ) : validatedRows.map((row, index) => (
                <tr key={row.id} className={!row.isValid ? "row-error" : ""}>
                  <td className="row-number">{index + 1}</td>
                  <td>
                    <input
                      className={!row.customer.trim() ? "input-error" : ""}
                      value={row.customer}
                      placeholder="Customer name"
                      onChange={(event) => updateRow(row.id, "customer", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className={!row.item.trim() ? "input-error" : ""}
                      value={row.item}
                      placeholder="Item name"
                      onChange={(event) => updateRow(row.id, "item", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className={row.errors.some((error) => error.toLowerCase().includes("quantity")) ? "input-error" : ""}
                      value={row.quantity}
                      placeholder="Qty"
                      onChange={(event) => updateRow(row.id, "quantity", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className={row.errors.some((error) => error.toLowerCase().includes("price")) ? "input-error" : ""}
                      value={row.price}
                      placeholder="Price"
                      onChange={(event) => updateRow(row.id, "price", event.target.value)}
                    />
                  </td>
                  <td className="amount-cell">{row.isValid ? money(row.finalAmount) : "—"}</td>
                  <td>
                    {row.isValid ? (
                      <span className="status status-ok">Valid</span>
                    ) : (
                      <div className="error-list">
                        <span className="status status-error">Needs correction</span>
                        <small>{row.errors.join(" · ")}</small>
                      </div>
                    )}
                  </td>
                  <td>
                    <button className="btn btn-remove" onClick={() => removeRow(row.id)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footnote">
          Quantity must be a whole number greater than zero. Price must be zero or more.
        </div>
      </section>

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Created Invoices</h2>
            <p className="muted">Open an invoice to view or print its details.</p>
          </div>
          <span className="section-count">{invoices.length} invoices</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Item</th>
                <th>Qty</th>
                <th>Price</th>
                <th>Final Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {invoices.length === 0 ? (
                <EmptyRow colSpan={8}>
                  No invoices created yet. Validate your records and click Create Invoices.
                </EmptyRow>
              ) : invoices.map((invoice) => (
                <tr key={invoice.invoiceNo}>
                  <td className="invoice-number">{invoice.invoiceNo}</td>
                  <td>{invoice.date}</td>
                  <td>{invoice.customer}</td>
                  <td>{invoice.item}</td>
                  <td>{invoice.quantity}</td>
                  <td>{money(invoice.price)}</td>
                  <td className="amount-cell">{money(invoice.finalAmount)}</td>
                  <td>
                    <button className="btn btn-small btn-secondary" onClick={() => setSelectedInvoice(invoice)}>
                      Open / Print
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedInvoice && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedInvoice(null);
        }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="invoice-modal-title">
            <div className="modal-heading no-print">
              <div>
                <span className="eyebrow">INVOICE PREVIEW</span>
                <h2 id="invoice-modal-title">Invoice Details</h2>
              </div>
              <button className="icon-button" onClick={() => setSelectedInvoice(null)} aria-label="Close invoice">×</button>
            </div>
            <div className="print-area">
              <InvoiceDocument invoice={selectedInvoice} />
            </div>
            <div className="modal-actions no-print">
              <button className="btn btn-secondary" onClick={() => setSelectedInvoice(null)}>Close</button>
              <button className="btn btn-primary" onClick={printInvoice}>Print Invoice</button>
            </div>
          </section>
        </div>
      )}
      <footer className="app-footer">CSV Data Cleaner & Invoice Maker <span>·</span> React + Vite</footer>
    </main>
  );
}

function StatCard({ title, value, tone = "" }) {
  return (
    <article className="stat-card">
      <p>{title}</p>
      <strong className={tone}>{value}</strong>
    </article>
  );
}

function EmptyRow({ colSpan, children }) {
  return (
    <tr>
      <td colSpan={colSpan} className="empty-state">{children}</td>
    </tr>
  );
}