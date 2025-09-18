# Frontend Payment History Implementation

## Context
Organizations need to view their payment history including manual top-ups, auto-recharges, and failed payment attempts. The backend tracks all payment transactions.

## Current State
- Backend records all payment transactions
- Payment history API endpoint available
- Need UI to display payment history with filtering

## Requirements

### 1. Payment History Section
Add a "Payment History" tab or section in billing that shows:
- List of all payment transactions
- Transaction details (amount, date, status, type)
- Filtering options (date range, status, type)
- Export/download capability
- Pagination for large histories

### 2. API Endpoint

#### Get Payment History
```
GET /api/v1/payment/history
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}
Query Parameters:
  page: 1
  limit: 20
  startDate: 2024-01-01
  endDate: 2024-12-31
  status: succeeded|failed|pending
  type: manual|auto_recharge

Response:
{
  "transactions": [
    {
      "id": "pi_xxx",
      "amount": 50.00,
      "currency": "USD",
      "status": "succeeded",
      "type": "manual",
      "paymentMethod": {
        "brand": "visa",
        "last4": "4242"
      },
      "createdAt": "2024-07-26T10:30:00Z",
      "description": "Balance top-up"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 145,
    "totalPages": 8
  }
}
```

### 3. Payment History Table Component
```javascript
const PaymentHistory = () => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    startDate: null,
    endDate: null,
    status: 'all',
    type: 'all'
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0
  });

  // Fetch and display logic
};
```

### 4. Table Layout
```javascript
<Table responsive hover>
  <thead>
    <tr>
      <th>Date</th>
      <th>Description</th>
      <th>Payment Method</th>
      <th>Amount</th>
      <th>Status</th>
      <th>Actions</th>
    </tr>
  </thead>
  <tbody>
    {transactions.map(transaction => (
      <tr key={transaction.id}>
        <td>{formatDate(transaction.createdAt)}</td>
        <td>
          {transaction.description}
          {transaction.type === 'auto_recharge' && 
            <Badge bg="info" className="ms-2">Auto</Badge>
          }
        </td>
        <td>
          {transaction.paymentMethod ? (
            <>
              <img src={`/card-icons/${transaction.paymentMethod.brand}.svg`} 
                   width="24" className="me-1" />
              •••• {transaction.paymentMethod.last4}
            </>
          ) : '-'}
        </td>
        <td>${transaction.amount.toFixed(2)}</td>
        <td>
          <StatusBadge status={transaction.status} />
        </td>
        <td>
          <Button size="sm" variant="link" 
                  onClick={() => viewReceipt(transaction.id)}>
            Receipt
          </Button>
        </td>
      </tr>
    ))}
  </tbody>
</Table>
```

### 5. Status Badge Component
```javascript
const StatusBadge = ({ status }) => {
  const variants = {
    succeeded: 'success',
    failed: 'danger',
    pending: 'warning',
    refunded: 'secondary'
  };

  const labels = {
    succeeded: 'Paid',
    failed: 'Failed',
    pending: 'Processing',
    refunded: 'Refunded'
  };

  return (
    <Badge bg={variants[status]}>
      {labels[status]}
    </Badge>
  );
};
```

### 6. Filtering Interface
```javascript
<Card className="mb-3">
  <Card.Body>
    <Row>
      <Col md={3}>
        <Form.Group>
          <Form.Label>Date Range</Form.Label>
          <DateRangePicker
            startDate={filters.startDate}
            endDate={filters.endDate}
            onChange={handleDateChange}
          />
        </Form.Group>
      </Col>
      <Col md={3}>
        <Form.Group>
          <Form.Label>Status</Form.Label>
          <Form.Select 
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="pending">Pending</option>
          </Form.Select>
        </Form.Group>
      </Col>
      <Col md={3}>
        <Form.Group>
          <Form.Label>Type</Form.Label>
          <Form.Select 
            value={filters.type}
            onChange={(e) => updateFilter('type', e.target.value)}
          >
            <option value="all">All Types</option>
            <option value="manual">Manual</option>
            <option value="auto_recharge">Auto-Recharge</option>
          </Form.Select>
        </Form.Group>
      </Col>
      <Col md={3} className="d-flex align-items-end">
        <Button onClick={handleExport} variant="outline-primary">
          <Icon name="download" /> Export
        </Button>
      </Col>
    </Row>
  </Card.Body>
</Card>
```

### 7. Receipt Modal
```javascript
const ReceiptModal = ({ transaction, show, onHide }) => (
  <Modal show={show} onHide={onHide}>
    <Modal.Header closeButton>
      <Modal.Title>Payment Receipt</Modal.Title>
    </Modal.Header>
    <Modal.Body>
      <dl className="row">
        <dt className="col-sm-4">Transaction ID</dt>
        <dd className="col-sm-8">{transaction.id}</dd>
        
        <dt className="col-sm-4">Date</dt>
        <dd className="col-sm-8">{formatDateTime(transaction.createdAt)}</dd>
        
        <dt className="col-sm-4">Amount</dt>
        <dd className="col-sm-8">${transaction.amount.toFixed(2)} USD</dd>
        
        <dt className="col-sm-4">Status</dt>
        <dd className="col-sm-8">
          <StatusBadge status={transaction.status} />
        </dd>
        
        <dt className="col-sm-4">Payment Method</dt>
        <dd className="col-sm-8">
          {transaction.paymentMethod.brand} •••• {transaction.paymentMethod.last4}
        </dd>
      </dl>
    </Modal.Body>
    <Modal.Footer>
      <Button variant="primary" onClick={() => downloadReceipt(transaction.id)}>
        Download PDF
      </Button>
      <Button variant="secondary" onClick={onHide}>Close</Button>
    </Modal.Footer>
  </Modal>
);
```

### 8. Export Functionality
```javascript
const handleExport = async () => {
  const params = new URLSearchParams({
    ...filters,
    format: 'csv'
  });
  
  const response = await fetch(`/api/v1/payment/history/export?${params}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organizationId
    }
  });
  
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `payment-history-${Date.now()}.csv`;
  a.click();
};
```

### 9. Empty State
```javascript
{transactions.length === 0 && !loading && (
  <div className="text-center py-5">
    <Icon name="receipt" size="3x" className="text-muted mb-3" />
    <h5>No payment history</h5>
    <p className="text-muted">
      {filters.status !== 'all' || filters.type !== 'all' 
        ? 'No transactions match your filters'
        : 'Your payment history will appear here'}
    </p>
  </div>
)}
```

### 10. Mobile Responsive View
For mobile devices, use a card-based layout:
```javascript
{isMobile && transactions.map(transaction => (
  <Card key={transaction.id} className="mb-2">
    <Card.Body>
      <div className="d-flex justify-content-between">
        <div>
          <h6>{transaction.description}</h6>
          <small className="text-muted">
            {formatDate(transaction.createdAt)}
          </small>
        </div>
        <div className="text-end">
          <h5>${transaction.amount.toFixed(2)}</h5>
          <StatusBadge status={transaction.status} />
        </div>
      </div>
    </Card.Body>
  </Card>
))}
```

## Expected Features
1. Sortable columns (date, amount)
2. Real-time status updates for pending transactions
3. Quick filters for common date ranges (Last 30 days, Last 90 days, etc.)
4. Search by transaction ID
5. Print-friendly receipt format
6. Aggregate statistics (total spent, average transaction, etc.)

## Performance Considerations
- Implement pagination to handle large transaction histories
- Cache results for recently viewed pages
- Lazy load receipt details
- Debounce filter changes to avoid excessive API calls