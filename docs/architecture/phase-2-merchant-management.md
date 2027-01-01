# Phase 2 — Merchant Registration and Management

## 1. Objective

Implement secure merchant registration and administrative management
for ADASSA Store.

Phase 2 establishes the merchant identity and approval foundation.
It does not implement product listings, storefronts, merchant self-service
offers, featured products or marketplace analytics.

## 2. Scope

### Included

- Merchant application submission by authenticated, email-verified users.
- Application status and applicant-facing status display.
- Administrative application review.
- Application approval and rejection.
- Merchant activation, suspension and reactivation.
- Merchant business profile creation.
- Administrative audit records.
- Firestore security rules and automated security tests.
- Integration with the existing customer account experience.

### Excluded

- Merchant product listings.
- Merchant storefronts.
- Merchant offer management.
- Featured product management.
- Homepage carousel management.
- Marketplace analytics.
- Merchant payments and subscriptions.

## 3. Identity and Authorization

Firebase Authentication remains the identity provider for both customers
and merchants.

A customer does not become a merchant merely by registering or verifying
an email address.

Administrator privileges are represented by a trusted Firebase custom
claim:

    admin: true

This claim must only be assigned through a trusted server-side
administrative provisioning procedure.

Merchant authorization is based on the corresponding Firestore merchant
record and its current status. Merchant privileges must not be granted
by client-side code or by an application submission.

An active merchant must have an approved merchant record associated
with the authenticated Firebase UID.

Suspended merchants must not be treated as active merchants.

## 4. Firestore Data Model

### 4.1 merchantApplications

Collection:

    merchantApplications/{applicationId}

Proposed fields:

- applicantUid
- businessName
- tradingName (optional)
- businessType
- contactName
- contactEmail
- contactPhone
- country
- parish (optional)
- businessAddress (optional)
- businessDescription
- status
- submittedAt
- reviewedAt (optional)
- reviewedBy (optional)
- rejectionReason (optional)

Application statuses:

- pending
- approved
- rejected
- withdrawn

The applicant UID is immutable after submission.

Applications must not contain administrator privileges or client-controlled
approval information.

Only trusted server-side operations may change application status.

### 4.2 merchants

Collection:

    merchants/{merchantId}

For Phase 2, merchantId will be the approved merchant's Firebase UID.
This establishes one merchant account per Firebase user.

Proposed fields:

- ownerUid
- businessName
- tradingName (optional)
- businessType
- contactName
- contactEmail
- contactPhone
- country
- parish (optional)
- businessAddress (optional)
- businessDescription
- status
- approvedAt
- approvedBy
- createdAt
- updatedAt

Merchant statuses:

- active
- suspended

Merchant records are created and managed exclusively by trusted
server-side operations.

### 4.3 adminAuditLogs

Collection:

    adminAuditLogs/{logId}

Proposed fields:

- actorUid
- action
- targetType
- targetId
- previousStatus (when applicable)
- newStatus (when applicable)
- reason (required for application rejection, merchant suspension and reactivation)
- createdAt

Audit records are append-only. Client-side creation, modification
and deletion are prohibited.

Administrative actions must generate corresponding audit records.

### 4.4 merchantApplicationSlots

Collection:

    merchantApplicationSlots/{applicantUid}

This is an internal server-side coordination collection. The document ID
is the applicant's Firebase UID.

Proposed fields:

- pendingApplicationId
- createdAt
- updatedAt

The collection enforces a maximum of one pending merchant application
per Firebase user.

When an application is submitted, a trusted Cloud Function must create
the application record and its corresponding slot in the same Firestore
transaction.

When an application is approved or rejected, the review operation must
update the application and release its slot in the same transaction.

A slot must not be released when the corresponding application
transaction fails.

The collection must remain inaccessible to browser clients. No client
read, create, update or delete permissions will be granted.

Slot documents and application references must be validated by trusted
server-side operations before use.

## 5. Application Workflow

1. A customer signs in to ADASSA Store.
2. The customer verifies their email address.
3. The customer opens the merchant application interface.
4. The customer submits business information.
5. A trusted Cloud Function validates the request and creates a
   pending application.
6. An administrator reviews the application.
7. The administrator approves or rejects the application.
8. Approval creates the merchant profile and marks the application
   approved in a controlled server-side operation.
9. Rejection records the decision and reason.
10. The applicant can view the resulting status.

A user must not be able to submit multiple pending applications
for the same merchant account.

## 6. Administrative Operations

Trusted Cloud Functions will provide the following operations:

- submitMerchantApplication
- listMerchantApplications
- reviewMerchantApplication
- updateMerchantStatus

### Application listing

The `listMerchantApplications` callable operation provides the
administrator's application review queue.

It must:

- Require an authenticated caller.
- Verify the administrator custom claim server-side.
- Support filtering by application status: pending, approved or rejected.
- Default to pending applications when no status is supplied.
- Sort applications by submission timestamp descending, with application
  ID as a deterministic secondary ordering.
- Use cursor-based pagination.
- Default to 20 records per page and enforce a maximum page size of 50.
- Return only fields required by the administrative review interface.
- Return a pagination cursor when another page is available.
- Reject invalid filters, page sizes and cursor values.
- Use the Firebase Admin SDK on the server; it must not grant browser
  clients direct access to the application collection.

The pagination cursor must preserve both the submission timestamp and
application ID so that records with identical timestamps are handled
reliably.

This is a read-only operation. It does not change application state
and does not create a mutation audit entry.

### Application review and merchant status

The review operation supports approval and rejection.

The status operation supports suspension and reactivation. Every status
change requires an administrative reason, which is preserved in the
audit record.

Every administrative mutation must:

- Authenticate the caller.
- Verify administrator privileges server-side.
- Validate all input.
- Enforce valid state transitions.
- Record an audit entry.
- Avoid trusting client-supplied actor identity or timestamps.

Approval must create the merchant record and update the application
as one logical operation, using an appropriate Firestore transaction
or batch strategy.

Administrative operations must not expose unrestricted Admin SDK access
to the browser.

## 7. Firestore Security

Existing Search History rules must remain intact.

The new rules must ensure:

- Applicants can read only their own application records.
- Clients cannot create, update or delete application records directly.
- Merchants can read only their own merchant profile.
- Clients cannot create, update or delete merchant records directly.
- Clients cannot read or modify administrative audit records directly.
- All other unspecified access remains denied.

Trusted Cloud Functions use Firebase Admin SDK and must independently
enforce authorization and validation.

## 8. Administrator Provisioning

Administrator privileges must be assigned out of band using a trusted
Firebase Admin SDK procedure.

The procedure must:

- Identify the intended Firebase UID explicitly.
- Assign the administrator custom claim.
- Avoid exposing service-account credentials.
- Be documented and auditable.
- Never be callable by an ordinary website user.

No public administrator-registration interface will be implemented.

The implementation and operational instructions are documented in
[Administrator provisioning operations guide](../operations/admin-provisioning.md).

## 9. Frontend Integration

The existing account page remains the customer authentication entry point.

For authenticated, verified users, the account experience will provide
access to merchant application functionality.

The interface will distinguish:

- Customer without an application.
- Application pending review.
- Application approved.
- Application rejected.
- Active merchant.
- Suspended merchant.

Administrative review will be provided through a separate, protected
administrative interface.

The administrative interface will retrieve its application review queue
through the `listMerchantApplications` callable operation. It will support
status filtering and cursor-based pagination, and will use the returned
application data to present applications for review. Approval, rejection,
suspension and reactivation will continue through their respective trusted
callable operations.

The browser must not receive unrestricted Admin SDK access or additional
Firestore permissions for administrative application listing or audit
records.

The existing sign-in, registration, email verification, password reset,
sign-out and Search History functionality must be preserved.

## 10. Security and Automated Testing

Callable Function tests must cover:

- Rejection of unauthenticated application-listing requests.
- Rejection of callers without the administrator custom claim.
- Acceptance of authorized administrators.
- Default filtering to pending applications.
- Filtering by each supported application status.
- Rejection of invalid status filters and page sizes.
- Enforcement of the maximum page size.
- Stable cursor pagination, including applications with identical
  submission timestamps.
- Return of only the fields required by the administrative interface.
- Correct handling of empty results and the final page.

Firestore emulator tests must cover:

- Existing Search History permissions.
- Application ownership and privacy.
- Rejection of direct client application writes.
- Rejection of merchant self-approval.
- Rejection of direct merchant profile writes.
- Merchant profile ownership.
- Audit log protection.
- Anonymous and unverified users.
- Cross-user access attempts.
- Default-deny behavior.

Cloud Function tests must cover:

- Authentication requirements.
- Email verification requirements.
- Administrator authorization.
- Input validation.
- Duplicate pending applications.
- Approval and rejection transitions.
- Merchant creation.
- Suspension and reactivation.
- Audit record creation.
- Unauthorized and malformed requests.

## 11. Implementation Sequence

1. Architecture and data model documentation.
2. Firestore security rules and emulator tests.
3. Trusted Cloud Functions and backend tests.
4. Secure administrator provisioning procedure.
5. Customer merchant application interface.
6. Administrative review interface.
7. Integration, regression testing and documentation.
8. Final review and deployment preparation.

No production deployment or merge to main without explicit approval.

## 12. Acceptance Criteria

Phase 2 is complete when:

- A verified customer can submit a merchant application.
- Applicants can see their own application status.
- Unauthorized users cannot access another applicant's information.
- Customers cannot grant themselves merchant privileges.
- Administrators can securely approve and reject applications.
- Approval creates the correct merchant profile.
- Administrators can suspend and reactivate merchants.
- Every administrative decision is auditable.
- Firestore and Cloud Function security tests pass.
- Existing authentication and Search History tests pass.
- The production eBay product search remains unaffected.
- Documentation accurately describes the implemented system.
