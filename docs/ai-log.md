# AI log

## Build 4

- **What I asked:** Implement the Build 4 in-memory REST API, services, repository, mock payments, examples, and API tests.
- **What came back:** Added reusable search/sort domain modules because the branch did not contain the Build 2 modules referenced by the prompt, then implemented the API layers and integration tests.
- **What was wrong (or unsure):** The prompt did not specify exact response envelopes or payment status codes, so responses use the resource directly and `402` for `PAYMENT_DECLINED`. The examples use the generated tier id captured from the response in real usage; the compact sample's placeholder should be replaced with that id.
