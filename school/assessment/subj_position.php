<?php

	include_once("../connections/connection.php");	
	
	//get variables 
	$class = $_GET['class'];
	$csession = $_GET['session'];
	$code = $_GET['code'];
	
		///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, t1.pclass , t1.ext , t1.total, t1.grade, t1.id  
							from schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code'
							order by t1.total desc") or die(mysql_error());
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
						WHERE t1.cid ='$class' and session = '$csession' and code = '$code'	
								") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
			$nwords = array("0TH", "1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH", "9TH", "10TH", "11TH", "12TH", "13TH", "14TH", "15TH", "16TH", "17TH", "18TH", "19TH", "2", 30 => "3", 40 => "4", 50 => "5", 60 => "6", 70 => "seventy", 80 => "eighty", 90 => "ninety" );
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['total'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.assessment
							set position ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				echo $words . "<br/>";
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.assessment
							set position ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				 
				 echo $words . "<br/>";
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.assessment
							set position ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				echo $words . "<br/>";
				
			}
			}
		}
				
				
		///end of position		
        
      ?>