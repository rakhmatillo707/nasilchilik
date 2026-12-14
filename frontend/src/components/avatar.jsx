const initials = (s = '') =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

/** Фойдаланувчи расми; расм бўлмаса — исмининг бош ҳарфлари */
export const Avatar = ({ user, className = '' }) => (
  <span className={'avatar ' + className}>{user.photo ? <img src={user.photo} alt="" /> : initials(user.full_name || user.username)}</span>
);
