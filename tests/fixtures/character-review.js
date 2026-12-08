import { character, poses } from '../../src/systems/character.js';
import { el } from '../../src/core/dom.js';
import '../../src/styles/shell.css';
import '../../src/styles/pet.css';
const review=document.querySelector('#review');
Object.assign(review.style,{height:'auto',padding:'24px',overflow:'visible',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gridTemplateRows:'auto',gap:'18px'});
for(const pose of Object.keys(poses)) {
  const art=character({hat:'cap-paper',bow:'bow-pink'},pose);
  review.append(el('figure',{style:'margin:0'},art,el('figcaption',{style:'text-align:center'},pose)));
}
