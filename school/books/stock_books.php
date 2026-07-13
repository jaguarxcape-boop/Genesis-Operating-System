<?php
include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	 
		
		$gt_mat = $_POST['mat_t'];
		$session  = $_POST['session'];
	
		if($gt_mat =='')
		{
			header("Location: stock_books1.php"); exit;
		}
	
	

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Stock Materials</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
           
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">STOCK SCHOOL ITEMS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
        <?php
			if(isset($_POST['send']))
			{
			 // get variables 
			 $cls = $_POST['cls'];
			 $dept = $_POST['dept'];
			 if ($cls == ' ' || $dept == ' ')
			 {
				 $cls = 0;
				 $dept = 0;
			 }
				 
			 
			 $gt_mat = $_POST['mat_t'];	
			 $session = $_POST['session'];
			 $fdate  = $_POST['fdate'];
			 $quant  = $_POST['quant'];
			 $cp  = $_POST['cp'];
			 $mat  = $_POST['mat'];
			 
			 $tt = $cp*$quant;
			 
			 $fday = substr($fdate,3,2);
			$fmonth = substr($fdate,0,2);
			$fyear = substr($fdate,6,4);
			$pdate = $fyear.'-'.$fmonth.'-'.$fday;
		
				// prevent duplication
				preventDuplication($mat, $pdate, $quant, $session, $dept, $cls );
				
				// insert into database
				$query_stock = mysql_query("insert into schoolmt.book_stock
											(mid, sdate, qant, session, userid, deptid, cid, amunt, total)
											values('$mat', '$pdate', '$quant', '$session', '$usid', '$dept', '$cls', '$cp', '$tt')") 
											or die(mysql_error());
				$qu_st_gage = mysql_query("select * from schoolmt.stock_gage
										where mid =  '$mat' and  deptid = '$dept' and cid = '$cls'") or die(mysql_error());
				
				if(mysql_num_rows($qu_st_gage) == 1)
				{
					////update stock gage
					$qu_update_gage = mysql_query("update schoolmt.stock_gage
													set squant = squant + '$quant' 
													where mid =  '$mat' and  deptid = '$dept' and cid = '$cls'") or die(mysql_error());
				}
				else
				{
					/// insert into stock gage
					$qu_insert_gage = mysql_query("insert into schoolmt.stock_gage
													(mid, squant, deptid, cid)
													values('$mat', '$quant', '$dept', '$cls')") or die(mysql_error());
				}
				
				echo "<div style='color:#09C; font-weight:bold;'>   Subject ". $mat. " added successfully </div>";
			}
			
			
			function preventDuplication($mat, $pdate, $quant, $session, $dept, $cls )
			{
				$qugetDuplicate = mysql_query("select * from schoolmt.book_stock
												where mid =  '$mat' and sdate = '$pdate' and qant = '$quant' and session = '$session' and 
												deptid = '$dept' and cid = '$cls'");	
				if(mysql_num_rows($qugetDuplicate) ==1)
				{
					echo "<div style='color:red; font-weight:bold;'> ";
					echo "Subject ". $mat ." already exists in the datbase." ;exit;
					echo "<div>";
				}
			}
			$get_books =  mysql_query("select t2.material, t1.squant, t3.class from schoolmt.stock_gage as t1
										left join schoolmt.materials as t2 on t2.mid = t1.mid
										left join schoolinfo.class as t3 on t3.cid = t1.cid
										order by t2.type") or die(mysql_error());
				
				
		?>
                                                              
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
      <tr>
       <td width="20%" class="gred">Level
         <div style="color:#F00; float:right; font-size:16px" >* </div></td> <td colspan="2">
        	<input type="hidden" name="mat_t" value="<?php  echo $gt_mat ?>" />
            <input type="hidden" name="session" value="<?php  echo $session ?>" />
        <?php
		   		if ($gt_mat != 1)
				{
		   ?>
         <select name="dept" required= "required">
             <option value=""> -- Department --</option>
             <?php
		   $tr_qu = mysql_query("select deptid, dept_name from schoolinfo.department
    								order by levelid ");
			while($yr = mysql_fetch_array($tr_qu))
			{
		   ?>
             <option value="<?php echo $yr['deptid']; ?>" > <?php echo $yr['dept_name']; ?> </option>
             <?php
			}
				}
			?>
            
             </select>
         &nbsp;&nbsp;&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;&nbsp;&nbsp;
           <?php
		   		if ($gt_mat == 2)
				{
		   ?>
           Class
           <select name="cls" required= "required">
             <option value=""> -- Class --</option>
             <?php
		   $tr_qu = mysql_query("select cid, class from schoolinfo.class
									where cid != 19
									order by levelid, class ");
			while($yr = mysql_fetch_array($tr_qu))
			{
		   ?>
             <option value="<?php echo $yr['cid']; ?>" > <?php echo $yr['class']; ?> </option>
             <?php
			}
			?>
           </select>
           <?php
           }
            
			?>
           
           &nbsp;&nbsp;&nbsp;&nbsp; Select Date
                                                       &nbsp;&nbsp;&nbsp;&nbsp; <input type="text" name="fdate" size="20" required ="required" id="date1" />
           </td>
         </tr> 
         
     <tr>
       <td class="gred">Materials
         <div style="color:#F00; float:right; font-size:16px" >* </div>
         </td> <td colspan="2">
           <select name="mat"  required= "required">
             
             
             
             <option value=""> -- Select Materials --</option>
             <?php
			 	// get level from database
				$queylevel = mysql_query("SELECT mid, material, t2.type_name  from schoolmt.materials as t1
											left join schoolmt.mat_type as t2 on t2.type = t1.type
											where t1.type = '$gt_mat'
											order by type_name, material;");
		  while($rowdept = mysql_fetch_array($queylevel))
		  {
		 ?>
             <option value="<?php  echo $rowdept['mid'];?>"> <?php  echo $rowdept['material'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
             
             
             &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;
             Number of Items <input type="text" name="quant" size="15" />
               &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;
             Cost Price  <input type="text" name="cp" size="15" />
         </td></tr>
          
                                                            <tr id='bgg'><td></td> <td>
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                                                            </td> <td></td></tr>
       </form>        
       
       <tr> <td colspan="3"> 
       	<p> </p>
       </td></tr>
       
       
       <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
       	<td> S/N</td>
        <td> SCHOOL MATERIAL</td>
        <td> QUANTITY</td>
       </tr>
       <?php
	   $n = 1;
	   	while($rwsubject = mysql_fetch_array($get_books))
		{
	   		
	   ?>
       <tr>
     		  <td >  <?php echo $n; ?>  </td>
               <td > <?php echo $rwsubject['class']. ' '.$rwsubject['material'];?>  </td>
                <td > <?php echo $rwsubject['squant']; ?>  </td>
       </tr>
       <?php
	   		$n++;
		}
	   ?>
     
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