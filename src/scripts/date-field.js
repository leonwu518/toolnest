/* 日期输入框的空状态占位
 *
 * Chrome / Firefox 的日历占位文字（中文环境的「年/月/日」、英文环境的 mm/dd/yyyy）
 * 由浏览器的安装语言决定，与页面无关。实测过三种写法都无效：
 *   <html lang="en">           → 仍显示「年 / 月 / 日」
 *   <input type="date" lang="en"> → 仍显示「年 / 月 / 日」
 * 所以要让英文站不出现汉字，只能遮住原生占位、换成语言无关的 YYYY-MM-DD。
 *
 * 只在「空值且未聚焦」时遮挡：一旦用户开始操作，交还原生控件，
 * 免得为了好看把正在输入的字段也藏起来。
 */
const PH = 'YYYY-MM-DD';

function sync(box, input) {
  const empty = !input.value;
  box.classList.toggle('is-empty', empty);
  const ghost = box.querySelector('.date-field-ph');
  if (ghost) ghost.textContent = empty ? (input.dataset.ph || PH) : '';
}

function wrap(input) {
  if (input.dataset.dateField) return;
  const box = document.createElement('span');
  box.className = 'date-field';
  input.replaceWith(box);
  box.appendChild(input);
  const ghost = document.createElement('span');
  ghost.className = 'date-field-ph';
  ghost.setAttribute('aria-hidden', 'true');
  box.appendChild(ghost);
  input.dataset.dateField = '1';
  sync(box, input);
  input.addEventListener('input', () => sync(box, input));
  input.addEventListener('change', () => sync(box, input));
}

export function initDateFields(root = document) {
  root.querySelectorAll('input[type="date"]').forEach(wrap);
}

/* My Links 等页面会整体重绘，用观察器兜住重新生成的输入框 */
export function watchDateFields() {
  initDateFields();
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches?.('input[type="date"]')) wrap(n);
        else n.querySelectorAll?.('input[type="date"]').forEach(wrap);
      }
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });
}
