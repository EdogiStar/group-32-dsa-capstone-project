export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key === 'className') node.className = value;
    else if (key === 'textContent') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  });
  for (const child of Array.isArray(children) ? children : [children]) if (child != null) node.append(child.nodeType ? child : document.createTextNode(String(child)));
  return node;
}

export function formatPrice(cents) { 
  return `₦${Math.round(cents / 100).toLocaleString('en-NG')}`; 
}
export function formatDate(value) { 
  return new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', hour12: true }); 
}
