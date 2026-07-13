<?php
	include_once("../connections/connection.php");
	
	//get current session
	$csession = $_POST['sess'];
	$cid = $_POST['class'];
	
	$quclass = mysql_query("SELECT * from schoolassess.sum_marks
			WHERE cid ='$cid' and session = '$csession'
			order by total desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(studid)) as id from schoolassess.sum_marks
								WHERE cid = 2 and  session = '$csession'") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 1;
		
			$nwords = array("0TH", "1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH", "9TH", "10TH", "11TH", "12TH", "13TH", "14TH", "15TH", "16TH", "17TH", "18TH", "19TH", "2", 30 => "3", 40 => "4", 50 => "5", 60 => "6", 70 => "7", 80 => "8", 90 => "9" );
function int_to_words($x)
       {
           global $nwords;
           if(!is_numeric($x))
           {
               $w = '#';
           }else if(fmod($x, 1) )
           {
               $w = '#';
           }else{
               if($x < 0)
               {
                   $w = 'minus ';
                   $x = -$x;
               }else{
                   $w = '';
               }
               if($x < 20)
               {
                   $w .= $nwords[$x];
               }else if($x < 100)
               {
                   $w .= $nwords[10 * floor($x/10)];
                   $r = fmod($x, 10);
                   if($r >= 0)
                   {
                       $w .= ''. $nwords[$r];
                   }
               } else if($x < 1000)
               {
                   $w .= $nwords[floor($x/100)] .' hundred';
                   $r = fmod($x, 100);
                   if($r > 0)
                   {
                       $w .= ' and '. int_to_words($r);
                   }
               } else if($x < 100000)
               {
                   $w .= int_to_words(floor($x/1000)) .' thousand';
                   $r = fmod($x, 1000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $w .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               } else {
                   $w .= int_to_words(floor($x/100000)) .' million';
                   $r = fmod($x, 100000);
                   if($r > 0)
                   {
                       $w .= ' ';
                       if($r < 100)
                       {
                           $word .= 'and ';
                       }
                       $w .= int_to_words($r);
                   }
               }
           }
           return $w;
	   }
	   
	while($qu_fetch = mysql_fetch_array($quclass))
	{
		$studid = $qu_fetch['studid'];
		$to_mark = $qu_fetch['total'];
		$words = ucwords(int_to_words($a));
		
		// prevent duplication
		$dupli_query = mysql_query("SELECT * from schoolassess.position
									WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
		
		if (mysql_num_rows($dupli_query) == 1)
		{
			
			$query1 = mysql_query("UPDATE schoolassess.position
									set total = '$to_mark', post = '$a' , position = '$words'
									WHERE studid = '$studid' and session = '$csession' and cid = '$cid'") or die(mysql_error());
		}
		else
		{
		
		
		
echo $a . "  === >>  ". $to_mark . " == >> " . $words;
		echo "<br/>";
		
		$query = mysql_query("insert into schoolassess.position
							(studid, session,cid,total,post, position)
							values('$studid','$csession','$cid','$to_mark','$a','$words')") or die(mysql_error());
		}
		$a++;
	}
	
	mysql_close($schoolcon);
	
	// redirect 
	header("Location: set_position.php");
?>