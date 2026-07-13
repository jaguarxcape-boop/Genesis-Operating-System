<?php
	include_once("../connections/connection.php");	
	
	//get variables 
	$class = $_GET['class'];
	$csession = $_GET['session'];
	$code = $_GET['code'];
	//$dept = $_GET['dept'];
	$sex = $_GET['sex'];
	$mork = $_GET['mk'];
	
	//echo "class" . $class. ">>ssess".$csession.">>code".$code.">>dep".$dept.">>mk".$mork;
	?>
    
    
<?php  
			if (isset($_POST['sendstud']))
			{
					// get defined variables
					$ccsession = $_POST['session'];
					$ccclass = $_POST['class'];
					$ccode = $_POST['code'];
					$studid = $_POST['studid'];
					$csex  = $_POST['sex'];
					$cmork = $_POST['mk'];
					$exam = $_POST['exam'];
					$grade = $_POST['grade'];
					
					$count_studid = count($studid);
					
					//echo $count_studid; 
					//echo $studid[3];
					
				////]]]]]]]]]]]]]]]]]]]] start case
				if($mork ==1)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk1 = '$exam[$i]', grd1 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk1 as tt, t1.grd1, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code'
							order by t1.mk1 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code' ") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst1 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst1 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst1 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
		
				}
			if($mork ==2)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk2 = '$exam[$i]', grd2 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk2 as tt, t1.grd2, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code' 
							order by t1.mk2 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code' ") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst2 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst2 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst2 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
			
				}
				if($mork ==3)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk3 = '$exam[$i]', grd3 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk3 as tt, t1.grd3, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code' 
							order by t1.mk3 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code' ") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst3 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst3 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst3 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
				
				}
				if($mork ==4)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk4 = '$exam[$i]', grd4 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk4 as tt, t1.grd4, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code' 
							order by t1.mk4 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code' ") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst4 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst4 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst4 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
			
				}
				if($mork ==5)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk5 = '$exam[$i]', grd5 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk5 as tt, t1.grd5, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code'
							order by t1.mk5 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code' ") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst5 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst5 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst5 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
		
				}
				if($mork ==6)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk6 = '$exam[$i]', grd6 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk6 as tt, t1.grd6, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code'
							order by t1.mk6 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code'") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst6 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst6 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst6 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
		
				}
				if($mork ==7)
				{	
					for ($i = 0; $i < $count_studid; $i++)
					{
						//update students assessment.
						$gtgrade = computeGrade($exam[$i]);
						$rmk = computeRemarks($exam[$i]);
						
						$insert_assess = "UPDATE schoolassess.mork
						set mk7 = '$exam[$i]', grd7 ='$gtgrade'
						WHERE studid ='$studid[$i]' and code = '$code' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
	///// position in the subject 
			//subject_position($form, $csession, $code, $class,$full);
				$quclass = mysql_query("SELECT t1.studid, mk7 as tt, t1.grd7, t1.id  
							from schoolassess.mork as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							WHERE t1.cid ='$class' and session = '$csession' and code = '$code' 
							order by t1.mk7 desc") or die(mysql_error());
			
	
	//count all students in the class
	$count_query = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid =t1.studid
								WHERE t1.cid ='$class' and session = '$csession' and code = '$code' ") or die(mysql_error());
	
	$count_fetch = mysql_fetch_array($count_query);
	 $count_t = $count_fetch['id'];
	
	$a = 0;
		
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
	   ///
	   
	   while($qu_fetch = mysql_fetch_array($quclass))
	{
		$a++;
		$tid[] = $qu_fetch['id'];
		$studid[] = $qu_fetch['studid'];
		$to_mark[] = $qu_fetch['tt'];
		
	}
		
		for ($i = 0; $i < $a; $i++)
		{
			if (($i == 0 ) )
			{
				$ooo = $tid[$i];
				$words = ucwords(int_to_words($i +1));
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst7 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}else
			{
			
			
			if ($to_mark[$i] == $to_mark[$i-1])
			{
				$words = ucwords(int_to_words($i));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst7 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
			}
			else
			{
				$words = ucwords(int_to_words($i+1));
				$ooo = $tid[$i];
				$qu_update = mysql_query("UPDATE schoolassess.mork
							set pst7 ='$words'
							WHERE id = '$ooo'")
							or die(mysql_error());
				
			}
			}
		}
				
				
		///end of position		
				
				}
					
			} ///// end of it all 
			
			function computeGrade($exm)
			{
				$grade = '';
				
					if ($exm =='' || $exm ==0)
					{
						$grade = 'IC';
					}
					else
					{
						
						$tt = $exm;
							
						$qu =mysql_query("SELECT grade, mark, remarks from schoolassess.grade_remarks
											WHERE mark <= '$tt' limit 1");
						$rw = mysql_fetch_assoc($qu);
						
						$grade= $rw['grade'];
						
					}
			
				return $grade;
			}
			
			function computeRemarks($exm)
			{
				$rmk = '';
				
					if ($exm ==''|| $exm ==0)
					{
						$rmk = '';
					}
					else
					{
						$tt = $exm;
							
						$qu =mysql_query("SELECT grade, mark, remarks from schoolassess.grade_remarks
											WHERE mark <= '$tt' limit 1");
						$rw = mysql_fetch_assoc($qu);
						
						$rmk= $rw['remarks'];
						
					}
			
				return $rmk;
			}
			

// get all students in the  class
	if($mork ==1)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk1 as exam, t1.grd1 as grade, t1.pst1 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession' and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}	if($mork ==2)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk2 as exam, t1.grd2 as grade, t1.pst2 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession'  and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}
	if($mork ==3)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk3 as exam, t1.grd3 as grade, t1.pst3 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession' and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}
	if($mork ==4)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk4 as exam, t1.grd4 as grade, t1.pst4 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession'  and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}
		if($mork ==5)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk5 as exam, t1.grd5 as grade, t1.pst5 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession'  and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}
	if($mork ==6)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk6 as exam, t1.grd6 as grade, t1.pst6 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession' and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}
	if($mork ==7)
	{
	$qustud_list = mysql_query("SELECT t1.studid, t1.code, t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname,'')) as
								 name, mk7 as exam, t1.grd7 as grade, t1.pst7 as position
								 from schoolassess.mork as t1
								left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
								WHERE t1.code = '$code' and t1.cid ='$class' and t1.session ='$csession'  and t2.sex = '$sex'
								order by t2.lname, t2.fname, t2.mname") or die(mysql_error());
    
}
				
				//]]]]]]]]]]]]]]]]]]]]]]]]]end of case
							
	// get subject name
	$gt_subject = mysql_query("SELECT subject_name from schoolinfo.subject
								WHERE code = '$code'") or die(mysql_error());
	$qu_subj_name = mysql_fetch_array($gt_subject);
	$subj_name = strtoupper($qu_subj_name['subject_name']);
	
	// get class name
	$tg_class = mysql_query("SELECT class from schoolinfo.class
							WHERE cid = '$class'") or die(mysql_error());
	$uq_cl = mysql_fetch_array($tg_class);
	$lc_class = $uq_cl['class'];
	//get classified class
		//get classified class
	//$cl_qu = mysql_query("SELECT clfd from schoolinfo.classified_class WHERE cfid = '$dept'") or die(mysql_error());
	//$cl_ft = mysql_fetch_array($cl_qu);
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>score sheet</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
#footer_bottom,#header { background-color:#0CC; }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




<style type="text/css">
#container #content #left_first_table tr .main_content #mid tr td form table {
	font-weight: bold;
}
</style>
</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
    
                    <div id="content">  <!--begins  content-->
                     
      <table width="99%" border="0" id="left_first_table">
                                		
                                		<tr>
                                        
          
                                    <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table width="100%" border="0" class="ui-corner-all" id='mid' style="margin-top:3%; font-size:12px; font-family:Georgia, 'Times New Roman', Times, serif; font-weight:100">
                                                    
                                                    		<tr class="me1">
                                                    		  <td class="ui-corner-top" style="padding:1%;">ADD STUDENTS 
          <?php
		  $qmk = mysql_query("SELECT mork from schoolassess.mork_headp WHERE session = '$csession' and mk = '$mork'") or die(mysql_error());
		  $fmk = mysql_fetch_array($qmk);
	$vmk = strtoupper($fmk['mork']);
	echo $vmk;
		  	
		  ?>
                                                              MARKS 
                                                      <?php  echo " =======>>>  ". $subj_name . " ==>>> ".$lc_class ; ?></td> </tr>
      
               
                                                            <tr>
                                                              <td style="color:#09C; font-weight:bold;">Please enter assessment marks of students</td> </tr>
      
      <form name="frm2" action="" method="post">
      <tr>
       <td>                                                     
      
    <table width="100%" border="0" cellpadding="0" cellspacing="1">
  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px" align="center">
    <td width="4%">No.
    	<input type="hidden" name="session" value="<?php  echo $csession;?>" />
        <input type="hidden" name="class" value="<?php echo $class; ?>" />
        <input type="hidden" name="code" value="<?php  echo $code;?>" />
        <input type="hidden" name="sex" value="<?php echo $sex; ?>" />
        <input type="hidden" name="mk" value="<?php echo $mork; ?>" />
    </td>
    <td width="29%">Name of Students</td>
    <td width="7%">EXM</td>
    
    <td width="18%">Grade</td>
  </tr>
  
  <tr style="background-color:#F1F1F1; color:#000; font-weight:bold; font-size:14px" align="center">
    <td>
    </td>
    <td></td>
    <td>(100)</td>
    
    <td></td>
  </tr>
  <?php
  	$num =1;
  while($rwstud_list = mysql_fetch_array($qustud_list))
  {
	  if($num%2 ==1)
			{
  ?>
  <tr style="background-color:#DDD" align="center">
    <td><?php echo $num; ?>
    	<input type="hidden" name="studid[]" value="<?php echo $rwstud_list['studid'] ?>" />
    </td>
    <td align="left"><?php  echo $rwstud_list['name'];?></td>
    <td><input type="text" size="4" value="<?php 
		if($rwstud_list['exam']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['exam'];
		}
		?>"  name="exam[]" maxlength="4"/></td>
   
    <td><input type="text" size="2" value="<?php  
		if($rwstud_list['exam']==0) 
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['grade'];
		}?>"  name="grade[]" disabled="disabled" id="disabled"/>
    <input type="hidden" size="4" value="<?php  echo $rwstud_list['grade']?>"  name="grade[]" />
    <input type="text" size="2" name="post" value="<?php echo $rwstud_list['position']; ?>" disabled="disabled" id="disabled" />
    </td>
  </tr>
  
  <?php
			}
			if($num%2 ==0)
			{
  ?>
  <tr style="background-color:#AAA" align="center">
    <td> <?php  echo $num;?></td>
    <td align="left"><?php  echo $rwstud_list['name'];?>
      <input type="hidden" name="studid[]" value="<?php echo $rwstud_list['studid'] ?>" />
    </td>
     <td><input type="text" size="4" value="<?php 
		if($rwstud_list['exam']==0)
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['exam'];
		}
		?>"  name="exam[]" maxlength="4"/></td>
    
    <td><input type="text" size="2" value="<?php  
		if($rwstud_list['exam']==0) 
		{
			echo '';
		}
		else
		{
			echo $rwstud_list['grade'];
		}?>"  name="grade[]" disabled="disabled" id="disabled"/>
    <input type="hidden" size="4" value="<?php  echo $rwstud_list['grade']?>"  name="grade[]" />
    <input type="text" size="2" name="post" value="<?php echo $rwstud_list['position']; ?>" disabled="disabled" id="disabled" />
    </td>
  </tr>
  
  <?php
			}
			$num ++;
  }
  ?>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    </tr>
</table>
                                 
                 
            </td>
        </tr>
        
        <tr> 
       	 <td> <input type="submit" name="sendstud" value="Save" id="send" /></td>
        	
        </tr>
                                                    
            </form>   
            
         <tr>
         	<td>
                        </td>
         </tr>                                 
                                                
                                           </table>     
                                              
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                </td>
                                                
                                                
                                                
                                                
                                          
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>