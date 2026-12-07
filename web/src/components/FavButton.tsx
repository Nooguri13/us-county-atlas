import { Link } from 'react-router-dom';
import { toggleFav, useFavs } from '../lib/favs';
export default function FavButton({ id }: { id: string }) {
  const favs = useFavs(); const on = favs.includes(id);
  return <span className="fav-wrap"><button className={`btn fav-btn ${on ? 'on' : ''}`} onClick={() => toggleFav(id)} aria-pressed={on}>{on ? '★ Saved' : '☆ Save'}</button>{on && <Link className="small" to="/my">My places ({favs.length}) →</Link>}</span>;
}
