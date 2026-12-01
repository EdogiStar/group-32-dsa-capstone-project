export class Queue {
  #head = null; #tail = null; #length = 0;
  enqueue(value) {
    const node = { value, next: null };
    if (this.#tail) this.#tail.next = node; else this.#head = node;
    this.#tail = node; this.#length += 1; return this.#length;
  }
  dequeue() {
    if (!this.#head) return undefined;
    const value = this.#head.value; this.#head = this.#head.next; this.#length -= 1;
    if (!this.#head) this.#tail = null;
    return value;
  }
  peek() { return this.#head?.value; }
  size() { return this.#length; }
}

export default Queue;
